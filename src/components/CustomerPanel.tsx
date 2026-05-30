import React, { useState, useEffect } from 'react';
import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  onSnapshot, 
  query, 
  where 
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { MenuItem, Table, Order, OrderItem, OrderStatus } from '../types';
import { 
  ShoppingBag, 
  Utensils, 
  Clock, 
  CheckCircle, 
  ArrowRight, 
  Plus, 
  Minus, 
  User, 
  AlertTriangle,
  History,
  Sparkles,
  Search,
  CheckCircle2,
  ListRestart,
  Camera
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface CustomerPanelProps {
  initialTableId: string | null;
}

export default function CustomerPanel({ initialTableId }: CustomerPanelProps) {
  // Navigation & Session states
  const [table, setTable] = useState<Table | null>(null);
  const [tableId, setTableId] = useState(initialTableId || '');
  const [tableError, setTableError] = useState<string | null>(null);
  const [restaurantName, setRestaurantName] = useState('Dine-In Hub');
  const [isVerifyingTable, setIsVerifyingTable] = useState(false);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [isMenuLoading, setIsMenuLoading] = useState(false);
  const [usingLocalFallback, setUsingLocalFallback] = useState(false);

  // Search State
  const [searchQuery, setSearchQuery] = useState('');

  // Local Client customer state
  const [customerId, setCustomerId] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [customerOrders, setCustomerOrders] = useState<Order[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Custom toast notification trigger helper
  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => prev === msg ? null : prev);
    }, 4000);
  };

  // Scanning with Camera State
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  // Clean up camera scanner on unmount
  useEffect(() => {
    return () => {
      const activeScanner = (window as any)._activeQrScanner;
      if (activeScanner) {
        try {
          if (activeScanner.isScanning) {
            activeScanner.stop().catch((e: any) => console.warn(e));
          }
        } catch (err) {
          console.warn("Cleanup scanner errored:", err);
        }
        (window as any)._activeQrScanner = null;
      }
    };
  }, []);

  const startCameraScanner = async () => {
    setIsScanning(true);
    setScanError(null);
    
    // Slight timeout to let the container render first
    setTimeout(async () => {
      try {
        const { Html5Qrcode } = await import('html5-qrcode');
        const elementId = "qr-camera-reader";
        
        const element = document.getElementById(elementId);
        if (!element) {
          throw new Error("Scanner preview container not mounted.");
        }
        
        const html5QrCode = new Html5Qrcode(elementId);
        (window as any)._activeQrScanner = html5QrCode;
        
        const config = {
          fps: 10,
          qrbox: (width: number, height: number) => {
            const size = Math.min(width, height) * 0.7;
            return { width: size, height: size };
          }
        };
        
        await html5QrCode.start(
          { facingMode: "environment" },
          config,
          (decodedText) => {
            stopCameraScanner();
            
            let detectedId = decodedText.trim();
            if (decodedText.includes('tableId=')) {
              try {
                // If it's a full link (e.g. from printed card) parse tableId query param
                if (decodedText.startsWith('http://') || decodedText.startsWith('https://')) {
                  const url = new URL(decodedText);
                  const qId = url.searchParams.get('tableId');
                  if (qId) detectedId = qId;
                } else {
                  const match = decodedText.match(/tableId=([^&]+)/);
                  if (match && match[1]) {
                    detectedId = match[1];
                  }
                }
              } catch (err) {
                const match = decodedText.match(/tableId=([^&]+)/);
                if (match && match[1]) {
                  detectedId = match[1];
                }
              }
            }
            
            setTableId(detectedId);
            verifyAndLoadTable(detectedId);
          },
          () => {
            // Error frame callback - ignore/silent
          }
        );
      } catch (err: any) {
        console.error("Camera access or scanner init error:", err);
        setScanError(err?.message || "Failed to access environment camera device. Ensure permissions are granted.");
        setIsScanning(false);
      }
    }, 150);
  };

  const stopCameraScanner = async () => {
    const activeScanner = (window as any)._activeQrScanner;
    if (activeScanner) {
      try {
        if (activeScanner.isScanning) {
          await activeScanner.stop();
        }
      } catch (err) {
        console.warn("Could not stop camera scanner:", err);
      }
      (window as any)._activeQrScanner = null;
    }
    setIsScanning(false);
  };

  // Cart state
  const [cart, setCart] = useState<{ [itemId: string]: number }>({});
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [orderSubmitting, setOrderSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState<'menu' | 'history'>('menu');

  // Load Menu and Orders from Local Storage in fallback
  const loadLocalMenu = (ownerId: string) => {
    setIsMenuLoading(true);
    try {
      const storedMenu = localStorage.getItem('qr_dine_menu_items');
      const allItems: MenuItem[] = storedMenu ? JSON.parse(storedMenu) : [];
      const filtered = allItems.filter(item => item.ownerId === ownerId);
      setMenuItems(filtered);
    } catch (e) {
      console.error("Local menu load failed", e);
    } finally {
      setIsMenuLoading(false);
    }
  };

  const loadLocalCustomerOrders = (cId: string) => {
    if (!cId) return;
    try {
      const storedOrders = localStorage.getItem('qr_dine_orders');
      const allOrders: Order[] = storedOrders ? JSON.parse(storedOrders) : [];
      const filtered = allOrders.filter(o => o.customerId === cId);
      filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setCustomerOrders(filtered);
    } catch (e) {
      console.warn("Local customer orders load failed", e);
    }
  };

  // Load/Generate customer tracking ID
  useEffect(() => {
    let trackingId = localStorage.getItem('qr_dine_in_customer_id');
    if (!trackingId) {
      trackingId = 'c_' + Math.random().toString(36).substring(2, 11);
      localStorage.setItem('qr_dine_in_customer_id', trackingId);
    }
    setCustomerId(trackingId);

    const storedName = localStorage.getItem('qr_dine_in_customer_name');
    if (storedName) {
      setCustomerName(storedName);
    }
  }, []);

  // Listen to Customer's Orders for Real-Time State updates
  useEffect(() => {
    if (!customerId) return;
    if (usingLocalFallback) {
      loadLocalCustomerOrders(customerId);
      return;
    }

    const ordersQuery = query(
      collection(db, 'orders'),
      where('customerId', '==', customerId)
    );

    const unsubscribe = onSnapshot(ordersQuery, (snapshot) => {
      const ords: Order[] = [];
      snapshot.forEach((docSnap) => {
        ords.push({ id: docSnap.id, ...docSnap.data() } as Order);
      });
      // Sort orders descending by time
      ords.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setCustomerOrders(ords);
    }, (error) => {
      console.warn("Could not query client order logs from Firestore. Failing back to local orders fallback...", error);
      setUsingLocalFallback(true);
      loadLocalCustomerOrders(customerId);
    });

    return () => unsubscribe();
  }, [customerId, usingLocalFallback]);

  // Sync state if another tab modifies storage in local fallback
  useEffect(() => {
    if (!usingLocalFallback) return;
    
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'qr_dine_menu_items' && table) {
        loadLocalMenu(table.ownerId);
      } else if (e.key === 'qr_dine_orders') {
        loadLocalCustomerOrders(customerId);
      } else if (e.key === 'qr_dine_tables' && table) {
        try {
          const storedTables = localStorage.getItem('qr_dine_tables');
          const allTables: Table[] = storedTables ? JSON.parse(storedTables) : [];
          const matched = allTables.find(t => t.id === table.id);
          if (matched) {
            setTable(matched);
          }
        } catch (err) {
          console.error(err);
        }
      }
    };
    
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [usingLocalFallback, table, customerId]);

  // Listen to menu items in real-time when table is verified
  useEffect(() => {
    if (!table || !table.ownerId) return;
    
    if (usingLocalFallback) {
      loadLocalMenu(table.ownerId);
      return;
    }
    
    setIsMenuLoading(true);
    const menuQuery = query(
      collection(db, 'menu_items'),
      where('ownerId', '==', table.ownerId)
    );
    
    const unsubscribe = onSnapshot(menuQuery, (snapshot) => {
      const items: MenuItem[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ id: docSnap.id, ...docSnap.data() } as MenuItem);
      });
      items.sort((a, b) => a.name.localeCompare(b.name));
      setMenuItems(items);
      setIsMenuLoading(false);
    }, (error) => {
      console.warn("Firestore menu items snapshot failed. Failing back locally.", error);
      setUsingLocalFallback(true);
      loadLocalMenu(table.ownerId);
      setIsMenuLoading(false);
    });
    
    return () => unsubscribe();
  }, [table?.id, table?.ownerId, usingLocalFallback]);

  // Load table details if tableId already present
  useEffect(() => {
    if (initialTableId) {
      verifyAndLoadTable(initialTableId);
    }
  }, [initialTableId]);

  // Verify Table from firestore
  const verifyAndLoadTable = async (idToVerify: string) => {
    const cleanId = idToVerify.trim();
    if (!cleanId) return;

    setIsVerifyingTable(true);
    setTableError(null);

    const tryLocalTableFallback = () => {
      try {
        const storedTables = localStorage.getItem('qr_dine_tables');
        const allTables: Table[] = storedTables ? JSON.parse(storedTables) : [];
        const matched = allTables.find(t => t.id === cleanId);
        if (matched) {
          // Check Expiry
          if (matched.expiresAt) {
            const expiry = new Date(matched.expiresAt);
            if (new Date() > expiry) {
              setTableError('This eating session has timed out. Please ask servers for a new QR Code.');
              setTable(null);
              setIsVerifyingTable(false);
              return true;
            }
          }

          // Get local name context if any
          const localRestName = localStorage.getItem(`restaurant_name_${matched.ownerId}`);
          if (localRestName) {
            setRestaurantName(localRestName);
          } else {
            setRestaurantName('Dine-In Hub');
          }

          setTable(matched);
          setUsingLocalFallback(true);
          loadLocalCustomerOrders(customerId);
          setIsVerifyingTable(false);
          return true;
        }
      } catch (localErr) {
        console.error("Local table check failed", localErr);
      }
      return false;
    };

    if (usingLocalFallback) {
      tryLocalTableFallback();
      setIsVerifyingTable(false);
      return;
    }

    try {
      const tableSnap = await getDoc(doc(db, 'tables', cleanId));
      if (!tableSnap.exists()) {
        const found = tryLocalTableFallback();
        if (!found) {
          setTableError('Invalid Table Code. The session does not exist or has expired.');
          setTable(null);
        }
        return;
      }

      const tableData = tableSnap.data() as Table;
      
      // Check Expiration
      if (tableData.expiresAt) {
        const expiry = new Date(tableData.expiresAt);
        if (new Date() > expiry) {
          setTableError('This eating session has timed out. Please ask servers for a new QR Code.');
          setTable(null);
          return;
        }
      }

      // Try to load dynamic restaurant profile name from database
      try {
        const profSnap = await getDoc(doc(db, 'profiles', tableData.ownerId));
        if (profSnap.exists()) {
          setRestaurantName(profSnap.data().restaurantName);
        } else {
          setRestaurantName('Dine-In Hub');
        }
      } catch (e) {
        console.warn("Could not load dynamic restaurant settings profile.", e);
        setRestaurantName('Dine-In Hub');
      }

      setTable(tableData);
    } catch (err) {
      console.warn("Unable to connect to database tables. Failing back to local offline tables...", err);
      const found = tryLocalTableFallback();
      if (!found) {
        setTableError('Unable to connect to database tables.');
      }
    } finally {
      setIsVerifyingTable(false);
    }
  };

  // Adjust cart items
  const addToCart = (itemId: string, maxQty: number) => {
    const current = cart[itemId] || 0;
    if (current >= maxQty) {
      triggerToast(`Sorry, only ${maxQty} servings are currently available in stock!`);
      return;
    }
    setCart({ ...cart, [itemId]: current + 1 });
  };

  const removeFromCart = (itemId: string) => {
    const current = cart[itemId] || 0;
    if (current <= 1) {
      const nextCart = { ...cart };
      delete nextCart[itemId];
      setCart(nextCart);
    } else {
      setCart({ ...cart, [itemId]: current - 1 });
    }
  };

  // Calculation helpers
  const cartItemCount = Object.keys(cart).reduce((total, key) => total + (cart[key] || 0), 0);
  
  const cartTotal = Object.keys(cart).reduce((total, itemId) => {
    const item = menuItems.find(m => m.id === itemId);
    const qty = cart[itemId] || 0;
    return total + (item ? item.price * qty : 0);
  }, 0);

  // Submit Order Process
  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim()) {
      triggerToast("Please enter your name to complete the order.");
      return;
    }
    if (!table) return;

    setOrderSubmitting(true);
    localStorage.setItem('qr_dine_in_customer_name', customerName.trim());

    const orderId = 'o_' + Math.random().toString(36).substring(2, 11);
    
    // Construct Order items JSON payload
    const itemsPayload: OrderItem[] = Object.keys(cart).map((itemId) => {
      const menuDetail = menuItems.find(m => m.id === itemId)!;
      return {
        id: itemId,
        name: menuDetail?.name || 'Item',
        price: menuDetail?.price || 0,
        quantity: Number(cart[itemId] || 0)
      };
    });

    const now = new Date().toISOString();
    const payload: Order = {
      id: orderId,
      tableId: table.id,
      tableName: table.tableName,
      items: itemsPayload,
      totalPrice: cartTotal,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
      ownerId: table.ownerId, // restaurant owner ID
      customerName: customerName.trim(),
      customerId: customerId
    };

    const syncLocalPlaceOrder = () => {
      try {
        const storedOrders = localStorage.getItem('qr_dine_orders');
        const allOrders: Order[] = storedOrders ? JSON.parse(storedOrders) : [];
        const nextAllOrders = [...allOrders.filter(o => o.id !== orderId), payload];
        localStorage.setItem('qr_dine_orders', JSON.stringify(nextAllOrders));
        
        // Decrement local quantities
        const storedMenu = localStorage.getItem('qr_dine_menu_items');
        if (storedMenu) {
          const allMenuItems: MenuItem[] = JSON.parse(storedMenu);
          const nextMenuItems = allMenuItems.map(m => {
            const bought = itemsPayload.find(ip => ip.id === m.id);
            if (bought) {
              return { ...m, quantity: Math.max(0, m.quantity - bought.quantity) };
            }
            return m;
          });
          localStorage.setItem('qr_dine_menu_items', JSON.stringify(nextMenuItems));
          if (usingLocalFallback) {
            setMenuItems(nextMenuItems.filter(item => item.ownerId === table.ownerId));
          }
        }

        if (usingLocalFallback) {
          setCustomerOrders(nextAllOrders.filter(o => o.customerId === customerId).sort((a,b) => b.createdAt.localeCompare(a.createdAt)));
        }
      } catch (err) {
        console.error("Local sync of placed order failed", err);
      }
    };

    if (usingLocalFallback) {
      syncLocalPlaceOrder();
      setCart({});
      setIsCheckoutOpen(false);
      setActiveTab('history');
      setOrderSubmitting(false);
    } else {
      try {
        await setDoc(doc(db, 'orders', orderId), payload);
        syncLocalPlaceOrder();
        setCart({});
        setIsCheckoutOpen(false);
        setActiveTab('history');
      } catch (err) {
        console.warn("Firestore order submission failed, saving to local storage fallback instead.", err);
        setUsingLocalFallback(true);
        syncLocalPlaceOrder();
        setCart({});
        setIsCheckoutOpen(false);
        setActiveTab('history');
      } finally {
        setOrderSubmitting(false);
      }
    }
  };

  // Filter Items
  const filteredMenuItems = menuItems.filter(item =>
    item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    item.description.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // 1. Initial Prompt Mode if table is not loaded
  if (!table) {
    return (
      <div id="customer_portal_init" className="w-full max-w-sm mx-auto bg-white border border-zinc-200 rounded-3xl shadow-xs overflow-hidden p-8 text-center space-y-6">
        <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto shadow-3xs border border-emerald-100">
          <Utensils className="w-6 h-6" />
        </div>
        
        <div className="space-y-1.5 animate-fade-in">
          <h2 className="text-xl font-extrabold font-sans text-zinc-900 tracking-tight">Dine-In Customer Menu</h2>
          <p className="text-zinc-400 text-xs leading-relaxed">
            Scan a table QR Code, click a workspace dine-in link, or write your table's unique Code ID below to book and order instantly.
          </p>
        </div>

        {tableError && (
          <div className="flex items-center gap-2 text-start bg-red-50 text-red-700 text-xs font-semibold p-4 rounded-xl border border-red-100/65">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>{tableError}</span>
          </div>
        )}

        <form 
          onSubmit={(e) => {
            e.preventDefault();
            verifyAndLoadTable(tableId);
          }} 
          className="space-y-4 text-start"
        >
          <div>
            <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1.5">
              Table / Code ID
            </label>
            <input
              type="text"
              required
              placeholder="e.g. t_qfef4"
              value={tableId}
              onChange={(e) => setTableId(e.target.value)}
              className="w-full px-4 py-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/15 focus:border-emerald-500 transition-colors text-sm font-mono text-center tracking-wider"
            />
          </div>

          <button
            type="submit"
            disabled={isVerifyingTable}
            className="w-full flex items-center justify-center gap-1 bg-emerald-500 hover:bg-emerald-600 text-white font-bold py-3.5 px-4 rounded-xl cursor-pointer disabled:opacity-50 transition-colors shadow-2xs text-sm"
          >
            {isVerifyingTable ? 'Verifying table...' : 'Open Table Menu'}
            {!isVerifyingTable && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>

        <div className="relative flex py-1 items-center">
          <div className="flex-grow border-t border-zinc-200/60"></div>
          <span className="flex-shrink mx-3 text-[10px] text-zinc-400 font-bold uppercase tracking-widest">Or Scan QR</span>
          <div className="flex-grow border-t border-zinc-200/60"></div>
        </div>

        {isScanning ? (
          <div className="space-y-4">
            <div className="bg-zinc-950 p-2.5 rounded-2xl border border-zinc-800 shadow-inner relative overflow-hidden">
              {/* Dynamic Overlay Box to show scanner guide */}
              <div className="absolute inset-0 border-2 border-emerald-500/30 m-8 rounded-xl pointer-events-none animate-pulse flex items-center justify-center z-10">
                <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-emerald-400"></div>
                <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-emerald-400"></div>
                <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-emerald-400"></div>
                <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-emerald-400"></div>
              </div>
              <div id="qr-camera-reader" className="w-full aspect-square bg-[#000000] rounded-xl overflow-hidden" />
            </div>
            
            {scanError && (
              <p className="text-red-500 text-xs font-semibold">{scanError}</p>
            )}

            <button
              type="button"
              onClick={stopCameraScanner}
              className="w-full py-2.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 hover:text-zinc-900 border border-zinc-200 rounded-xl font-bold cursor-pointer text-xs flex items-center justify-center gap-1 transition-colors"
            >
              Cancel Scanning
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={startCameraScanner}
            className="w-full flex items-center justify-center gap-1.5 bg-zinc-900 hover:bg-zinc-800 text-white font-bold py-3.5 px-4 rounded-xl cursor-pointer transition-colors shadow-2xs text-sm"
          >
            <Camera className="w-4.5 h-4.5 text-emerald-400" />
            Scan QR via Camera
          </button>
        )}

        <div className="pt-1.5">
          <p className="text-[9px] text-zinc-400 font-mono">
            Requires active table ID. Timed codes expire according to owner specs.
          </p>
        </div>
      </div>
    );
  }

  // 2. Main Verified Customer Screen
  return (
    <div id="customer_portal_main" className="w-full max-w-4xl mx-auto space-y-6">
      
      {/* Table status header bar */}
      <div className="flex items-center justify-between bg-zinc-900 border border-zinc-800 text-white p-5 rounded-3xl shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-emerald-500 rounded-xl text-zinc-950 flex items-center justify-center font-bold shadow-xs">
            ◈
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-emerald-420 font-mono uppercase tracking-wider">Welcome To {restaurantName}</span>
            <h2 className="font-extrabold text-md tracking-tight flex items-center gap-2">
              {table.tableName}
              {usingLocalFallback && (
                <span className="text-[9px] bg-amber-500/15 text-amber-300 border border-amber-500/40 px-1.5 py-0.5 rounded-full font-sans font-bold tracking-normal animate-pulse">
                  Offline Mode
                </span>
              )}
            </h2>
          </div>
        </div>

        {/* Tab Toggle for Customer Options */}
        <div className="flex bg-zinc-800 p-1 rounded-xl text-xs font-semibold border border-zinc-700/60">
          <button
            onClick={() => setActiveTab('menu')}
            className={`px-4.5 py-1.5 rounded-lg transition-all cursor-pointer ${activeTab === 'menu' ? 'bg-white text-zinc-950 font-bold shadow-xs' : 'text-zinc-400 hover:text-white'}`}
          >
            Food Menu
          </button>
          
          <button
            onClick={() => setActiveTab('history')}
            className={`relative px-4.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${activeTab === 'history' ? 'bg-white text-zinc-950 font-bold shadow-xs' : 'text-zinc-400 hover:text-white'}`}
          >
            <History className="w-3.5 h-3.5" />
            My Orders
            {customerOrders.length > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-emerald-500 text-zinc-950 rounded-full flex items-center justify-center text-[9px] font-black border border-zinc-900">
                {customerOrders.length}
              </span>
            )}
          </button>
        </div>
      </div>

      <AnimatePresence mode="wait">
        
        {/* SUBTAB 1: MENU AND CART EXPLORER */}
        {activeTab === 'menu' && (
          <motion.div
            key="customer_menu"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="grid grid-cols-1 lg:grid-cols-3 gap-6"
          >
            {/* List Menu items */}
            <div className="lg:col-span-2 space-y-4">
              
              {/* Search filter */}
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                <input
                  type="text"
                  placeholder="Search our delicious dishes, kacchi, drinks, dessert..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-white border border-zinc-200 shadow-xs text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/15 focus:border-emerald-500 transition-colors rounded-xl"
                />
              </div>

              {isMenuLoading ? (
                <div className="flex flex-col items-center justify-center py-24 bg-white rounded-2xl border border-zinc-200/90 shadow-2xs space-y-3">
                  <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
                  <p className="text-xs text-zinc-400 font-medium font-mono">Fetching warm dishes...</p>
                </div>
              ) : filteredMenuItems.length === 0 ? (
                <div className="text-center py-24 bg-white rounded-2xl border border-zinc-200/90 shadow-xs text-zinc-400 space-y-2">
                  <Utensils className="w-10 h-10 mx-auto opacity-30 text-zinc-400" />
                  <p className="font-semibold text-sm text-zinc-700">No items found matching "{searchQuery}"</p>
                  <p className="text-xs">Try searching for other items on the menu.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredMenuItems.map((item) => {
                    const cartQty = cart[item.id] || 0;
                    const isOutOfStock = item.quantity <= 0;

                    return (
                      <div key={item.id} className="bg-white border border-zinc-200/90 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-3xs hover:border-emerald-300 transition-all duration-300 hover:shadow-xs">
                        <div className="space-y-1.5 flex-1 max-w-lg">
                          <div className="flex items-center gap-2">
                            <h3 className="font-bold text-zinc-900 text-sm sm:text-base leading-tight">{item.name}</h3>
                            {item.quantity <= 10 && !isOutOfStock && (
                              <span className="text-[9px] bg-emerald-50 text-emerald-800 px-1.5 py-0.5 rounded border border-emerald-100 font-bold uppercase tracking-wider">
                                Limited serve
                              </span>
                            )}
                          </div>
                          
                          <p className="text-xs text-zinc-400 line-clamp-2 md:line-clamp-none font-medium leading-relaxed">
                            {item.description}
                          </p>

                          <div className="flex items-center gap-4 text-[10px] text-zinc-400 font-mono pt-1">
                            <span className="font-extrabold text-zinc-900 text-sm">৳ {item.price} BDT</span>
                            <span>•</span>
                            <span className={`font-bold ${isOutOfStock ? 'text-red-500' : 'text-emerald-700'}`}>
                              {isOutOfStock ? 'Sold Out' : `Serving Left: ${item.quantity}`}
                            </span>
                          </div>
                        </div>

                        {/* Order additions box */}
                        <div className="flex sm:flex-col items-center justify-between sm:justify-center gap-3 shrink-0">
                          {isOutOfStock ? (
                            <span className="text-xs font-semibold text-zinc-400 bg-zinc-50 px-3.5 py-2 border border-zinc-150 rounded-xl">
                              Unavailable
                            </span>
                          ) : cartQty > 0 ? (
                            <div className="flex items-center gap-3 bg-emerald-55/10 border border-emerald-100/70 p-1.5 rounded-xl">
                              <button
                                onClick={() => removeFromCart(item.id)}
                                className="w-8 h-8 rounded-lg bg-white border border-emerald-250 text-emerald-805 hover:bg-emerald-50 flex items-center justify-center font-bold sticky cursor-pointer transition-colors"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="font-extrabold text-sm text-zinc-900 select-none min-w-[20px] text-center font-mono">
                                {cartQty}
                              </span>
                              <button
                                onClick={() => addToCart(item.id, item.quantity)}
                                className="w-8 h-8 rounded-lg bg-white border border-emerald-250 text-emerald-805 hover:bg-emerald-50 flex items-center justify-center font-bold sticky cursor-pointer transition-colors"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => addToCart(item.id, item.quantity)}
                              className="flex items-center gap-1.5 px-4.5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl cursor-pointer transition-all shadow-3xs"
                            >
                              <Plus className="w-3.5 h-3.5" /> Add to Order
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Shopping Cart Drawer */}
            <div className="bg-white p-6 rounded-2xl border border-zinc-200/90 shadow-2xs h-fit space-y-4">
              <h3 className="font-bold text-zinc-900 flex items-center gap-2 border-b border-zinc-100 pb-3">
                <ShoppingBag className="w-5 h-5 text-emerald-500" />
                Active Cart ({cartItemCount} items)
              </h3>

              {cartItemCount === 0 ? (
                <div className="text-center py-12 text-zinc-400 space-y-2">
                  <ShoppingBag className="w-10 h-10 mx-auto opacity-20 animate-bounce text-zinc-400" />
                  <p className="text-xs font-medium">Select delicious food from left to compile your tray.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Cart Item rows */}
                  <div className="divide-y divide-zinc-100 max-h-[250px] overflow-y-auto pr-1">
                    {Object.keys(cart).map((itemId) => {
                      const details = menuItems.find(m => m.id === itemId);
                      if (!details) return null;
                      const qty = cart[itemId] || 0;

                      return (
                        <div key={itemId} className="py-2.5 flex items-center justify-between text-xs text-zinc-800">
                          <div className="flex-1 pr-4">
                            <p className="font-bold text-zinc-900 leading-tight">{details.name}</p>
                            <p className="text-[10px] text-zinc-400 font-mono mt-0.5">{qty} x {details.price} BDT</p>
                          </div>
                          
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#111] font-mono shrink-0 mr-1">
                              {details.price * qty} ৳
                            </span>
                            <button
                              onClick={() => removeFromCart(itemId)}
                              className="p-1 text-zinc-400 hover:text-red-500 rounded-md cursor-pointer transition-colors"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Calculations */}
                  <div className="border-t border-zinc-100 pt-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-xs text-zinc-500 font-mono">
                      <span>Service Vat (0%)</span>
                      <span>Included</span>
                    </div>
                    <div className="flex items-center justify-between text-sm pt-2 border-t border-dashed border-zinc-200">
                      <span className="font-bold text-zinc-900">Payable Total:</span>
                      <span className="font-extrabold text-emerald-600 font-mono text-base">{cartTotal} BDT</span>
                    </div>

                    <button
                      onClick={() => setIsCheckoutOpen(true)}
                      className="w-full flex items-center justify-center gap-2 bg-zinc-950 hover:bg-zinc-850 text-white font-bold py-3 px-4 rounded-xl cursor-pointer transition-colors text-sm shadow-md mt-2"
                    >
                      Place Dine-In Order <ArrowRight className="w-4 h-4 text-amber-400" />
                    </button>
                  </div>
                </div>
              )}
            </div>

          </motion.div>
        )}

        {/* SUBTAB 2: ORDER HISTORY AND LIVE STATUS */}
        {activeTab === 'history' && (
          <motion.div
            key="customer_history"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-4 animate-fade-in"
          >
            <h3 className="font-bold text-zinc-900 flex items-center gap-2 pb-2">
              <History className="w-5 h-5 text-emerald-500" />
              Live Order Tracker
            </h3>

            {customerOrders.length === 0 ? (
              <div className="text-center py-20 bg-white rounded-3xl border border-zinc-200 shadow-3xs text-zinc-400 space-y-4">
                <div className="w-12 h-12 bg-zinc-50 rounded-full flex items-center justify-center mx-auto border border-zinc-150">
                  <ShoppingBag className="w-6 h-6 opacity-40 text-zinc-400" />
                </div>
                <div>
                  <p className="font-semibold text-sm text-zinc-700">No orders placed under this session yet.</p>
                  <p className="text-xs text-zinc-450 mt-1">Once you confirm checkout, live cooking pipeline steps will reflect in real-time!</p>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {customerOrders.map(order => {
                  const isPending = order.status === 'pending';
                  const isPreparing = order.status === 'preparing';
                  const isReady = order.status === 'ready';

                  return (
                    <div key={order.id} className="bg-white border border-zinc-200 rounded-2xl p-5 md:p-6 shadow-3xs space-y-5">
                      
                      {/* Order status tracking steps visualizer */}
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-100 pb-5">
                        <div>
                          <span className="text-[10px] text-zinc-450 font-mono uppercase font-bold tracking-wider">ORDER SKU: {order.id.slice(0, 8)}</span>
                          <h4 className="font-extrabold text-zinc-900 text-sm mt-0.5">{order.customerName} @ {order.tableName}</h4>
                        </div>

                        {/* Interactive flow path bar */}
                        <div className="flex items-center gap-1 sm:gap-2 text-[10px] sm:text-xs font-bold text-zinc-400">
                          
                          {/* Pending Stage */}
                          <div className={`flex items-center gap-1 px-3 py-1 rounded-full border ${isPending ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-transparent border-transparent text-zinc-400'}`}>
                            <Clock className="w-3.5 h-3.5" />
                            <span>Pending</span>
                          </div>

                          <span className="text-zinc-300">➔</span>

                          {/* Cooking Stage */}
                          <div className={`flex items-center gap-1 px-3 py-1 rounded-full border ${isPreparing ? 'bg-blue-55/15 text-blue-700 border-blue-200' : 'bg-transparent border-transparent text-zinc-400'}`}>
                            <Utensils className={`w-3.5 h-3.5 ${isPreparing ? 'animate-bounce' : ''}`} />
                            <span>In Kitchen</span>
                          </div>

                          <span className="text-zinc-300">➔</span>

                          {/* Servant Delivered / Ready Stage */}
                          <div className={`flex items-center gap-1 px-3 py-1 rounded-full border ${isReady ? 'bg-emerald-55/15 text-emerald-800 border-emerald-250' : 'bg-transparent border-transparent text-zinc-400'}`}>
                            <CheckCircle className="w-3.5 h-3.5 font-bold" />
                            <span>Ready / Served</span>
                          </div>

                        </div>
                      </div>

                      {/* Items rows */}
                      <div className="divide-y divide-zinc-100">
                        {order.items.map((item, index) => (
                          <div key={index} className="py-2.5 flex items-center justify-between text-xs text-zinc-700">
                            <span>{item.name} <strong className="text-zinc-400 font-mono font-normal">x{item.quantity}</strong></span>
                            <span className="font-mono text-zinc-555">{item.price * item.quantity} ৳</span>
                          </div>
                        ))}
                      </div>

                      {/* Total */}
                      <div className="border-t border-zinc-100 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="text-[10px] text-zinc-400 font-mono tracking-wider font-semibold">STATUS NOTIFICATIONS UPDATE LIVE</p>
                          {isReady && (
                            <p className="text-[11.5px] text-emerald-700 font-extrabold flex items-center gap-1 mt-1">
                              <CheckCircle2 className="w-4 h-4" /> Delivered! Order served hot. Enjoy your dish.
                            </p>
                          )}
                          {isPreparing && (
                            <p className="text-[11.5px] text-blue-650 font-bold flex items-center gap-1 mt-1">
                              <Clock className="w-4 h-4 animate-spin" /> Chef is currently preparation-cooking your order.
                            </p>
                          )}
                          {isPending && (
                            <p className="text-[11.5px] text-amber-700 font-bold flex items-center gap-1 mt-1">
                              <Clock className="w-4 h-4 animate-pulse" /> Received. Waiting kitchen stove allocation.
                            </p>
                          )}
                        </div>

                        <div className="text-start sm:text-end">
                          <p className="text-zinc-400 font-mono tracking-wider text-[10px]">TOTAL PAYABLE:</p>
                          <p className="font-black text-zinc-900 font-mono text-sm sm:text-base">{order.totalPrice} ৳ BDT</p>
                        </div>
                      </div>

                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}

      </AnimatePresence>

      {/* Checkout Name Dialogue Modal */}
      {isCheckoutOpen && (
        <div className="fixed inset-0 bg-zinc-950/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <motion.div 
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white w-full max-w-sm rounded-3xl p-6 border border-zinc-200 shadow-md space-y-5"
          >
            <div className="text-center">
              <div className="inline-flex items-center justify-center w-12 h-12 bg-emerald-50 text-emerald-500 rounded-2xl mb-3 border border-emerald-100 shadow-3xs">
                <User className="w-5 h-5" />
              </div>
              <h4 className="text-lg font-bold text-zinc-900">Specify Identifier Name</h4>
              <p className="text-xs text-zinc-400 mt-1">Provide a brief name to let staff place the tray at your seat.</p>
            </div>

            <form onSubmit={handlePlaceOrder} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1.5">
                  Your Identifier Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Robin Rahman"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-4 py-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/15 focus:border-emerald-500 transition-colors text-sm font-sans"
                />
              </div>

              <div className="bg-zinc-50 p-3.5 rounded-xl text-[10px] text-zinc-500 font-mono leading-relaxed flex items-start gap-2 border border-zinc-200">
                <Sparkles className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0 mt-0.5" />
                <span>Submitting routes your request of {cartTotal} BDT instantly to the chef kitchen board!</span>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCheckoutOpen(false)}
                  className="flex-1 py-2.5 bg-zinc-100 hover:bg-zinc-200 rounded-xl cursor-pointer text-zinc-650 text-xs font-bold transition-all border border-zinc-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={orderSubmitting}
                  className="flex-1 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-xl cursor-pointer transition-all disabled:opacity-50 text-xs shadow-2xs"
                >
                  {orderSubmitting ? 'Sending...' : 'Confirm Order'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* Toast Notification Container */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-zinc-950/95 border border-zinc-800 text-white font-sans text-xs px-4.5 py-3 rounded-2xl shadow-xl z-[999] flex items-center gap-2.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-450 animate-pulse"></span>
          <span className="font-semibold">{toastMessage}</span>
        </div>
      )}

    </div>
  );
}
