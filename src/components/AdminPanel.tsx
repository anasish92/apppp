import React, { useState, useEffect } from 'react';
import { 
  collection, 
  addDoc, 
  setDoc,
  doc, 
  deleteDoc, 
  updateDoc, 
  onSnapshot, 
  query, 
  where,
  orderBy,
  getDoc,
  getDocFromServer
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import { MenuItem, Table, Order, OrderStatus } from '../types';
import { 
  Plus, 
  Trash2, 
  QrCode, 
  ListOrdered, 
  LogOut, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  UtensilsCrossed, 
  FileText, 
  Share2, 
  ExternalLink,
  Copy,
  ChefHat
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface AdminPanelProps {
  user: any;
}

type TabType = 'menu' | 'tables' | 'orders';

export default function AdminPanel({ user }: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<TabType>('orders');
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [tables, setTables] = useState<Table[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [usingLocalFallback, setUsingLocalFallback] = useState(false);
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);
  
  // Loading & Action states
  const [isLoading, setIsLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Form states - Menu Item
  const [itemName, setItemName] = useState('');
  const [itemQuantity, setItemQuantity] = useState<number>(50);
  const [itemPrice, setItemPrice] = useState<number>(150);
  const [itemDescription, setItemDescription] = useState('');
  const [menuError, setMenuError] = useState<string | null>(null);

  // Form states - Table Generator
  const [tableName, setTableName] = useState('');
  const [customTableId, setCustomTableId] = useState('');
  const [expiryOption, setExpiryOption] = useState<'permanent' | '5min' | '30min' | '2hours'>('permanent');
  const [tableError, setTableError] = useState<string | null>(null);

  // Fetch local restaurant name if stored during signup, or fall back to profile state
  const [restaurantName, setRestaurantName] = useState(() => {
    const storedName = localStorage.getItem(`restaurant_name_${user.uid}`);
    return storedName || user.email?.split('@')[0] || 'My Restaurant';
  });

  // Fetch Profile settings from Firestore if connected
  useEffect(() => {
    if (usingLocalFallback) return;
    const fetchProfile = async () => {
      try {
        const profileRef = doc(db, 'profiles', user.uid);
        const profileSnap = await getDoc(profileRef);
        if (profileSnap.exists()) {
          const cloudName = profileSnap.data().restaurantName;
          setRestaurantName(cloudName);
          localStorage.setItem(`restaurant_name_${user.uid}`, cloudName);
        } else {
          // If no profile document exists, lets create one automatically using current name
          await setDoc(profileRef, {
            uid: user.uid,
            restaurantName: restaurantName,
            createdAt: new Date().toISOString()
          });
        }
      } catch (err) {
        console.warn("Could not query profiles collection in Firestore", err);
      }
    };
    fetchProfile();
  }, [user.uid, usingLocalFallback]);

  // Handle Try Reconnect & Sync Live
  const handleTryReconnectLive = async () => {
    setIsLoading(true);
    setMenuError(null);
    setTableError(null);
    
    try {
      // 1. Test database connection
      await getDocFromServer(doc(db, 'profiles', 'test_connection'));
      
      console.log("Database reachable! Initiating synchronization...");
      
      // Load any existing local menu items
      const storedMenu = localStorage.getItem('qr_dine_menu_items');
      const localMenu: MenuItem[] = storedMenu ? JSON.parse(storedMenu) : [];
      const myLocalMenu = localMenu.filter(item => item.ownerId === user.uid);
      
      // Upload local menu items
      for (const item of myLocalMenu) {
        await setDoc(doc(db, 'menu_items', item.id), item);
      }
      
      // Load and upload local tables
      const storedTables = localStorage.getItem('qr_dine_tables');
      const localTables: Table[] = storedTables ? JSON.parse(storedTables) : [];
      const myLocalTables = localTables.filter(t => t.ownerId === user.uid);
      
      for (const t of myLocalTables) {
        await setDoc(doc(db, 'tables', t.id), t);
      }
      
      // Load and upload local profile
      const storedName = localStorage.getItem(`restaurant_name_${user.uid}`);
      const myRestaurantName = storedName || user.email?.split('@')[0] || 'My Restaurant';
      
      await setDoc(doc(db, 'profiles', user.uid), {
        uid: user.uid,
        restaurantName: myRestaurantName,
        createdAt: new Date().toISOString()
      });
      
      // Clear local simulation flag
      setUsingLocalFallback(false);
      
      alert("Successfully synchronized all local data to your Live Firebase Cloud Database! Everything is now safe and synced across devices.");
    } catch (err: any) {
      console.error("Failed to connect or synchronize to Live Database: ", err);
      alert(`Could not connect to Live Cloud Database. Please check your Firestore provisioning. Description: ${err.message || err}`);
    } finally {
      setIsLoading(false);
    }
  };

  // Load local storage fallback datasets
  const loadLocalData = () => {
    setUsingLocalFallback(true);
    
    // Load Menu Items
    try {
      const storedMenu = localStorage.getItem('qr_dine_menu_items');
      const allItems: MenuItem[] = storedMenu ? JSON.parse(storedMenu) : [];
      const filteredItems = allItems.filter(item => item.ownerId === user.uid);
      filteredItems.sort((a, b) => a.name.localeCompare(b.name));
      setMenuItems(filteredItems);
    } catch (e) {
      console.warn("localStorage menu read error", e);
    }

    // Load Tables
    try {
      const storedTables = localStorage.getItem('qr_dine_tables');
      const allTables: Table[] = storedTables ? JSON.parse(storedTables) : [];
      const filteredTables = allTables.filter(t => t.ownerId === user.uid);
      filteredTables.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setTables(filteredTables);
    } catch (e) {
      console.warn("localStorage tables read error", e);
    }

    // Load Orders
    try {
      const storedOrders = localStorage.getItem('qr_dine_orders');
      const allOrders: Order[] = storedOrders ? JSON.parse(storedOrders) : [];
      const filteredOrders = allOrders.filter(o => o.ownerId === user.uid);
      filteredOrders.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setOrders(filteredOrders);
    } catch (e) {
      console.warn("localStorage orders read error", e);
    }
    
    setIsLoading(false);
  };

  // Sync state if another tab modifies storage in local fallback
  useEffect(() => {
    if (!usingLocalFallback) return;
    
    const handleStorageChange = (e: StorageEvent) => {
      if (['qr_dine_menu_items', 'qr_dine_tables', 'qr_dine_orders'].includes(e.key || '')) {
        loadLocalData();
      }
    };
    
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [usingLocalFallback]);

  // Real-time Listeners
  useEffect(() => {
    if (usingLocalFallback) {
      loadLocalData();
      return;
    }

    setIsLoading(true);
    
    // Listen to Menu Items
    const menuQuery = query(
      collection(db, 'menu_items'),
      where('ownerId', '==', user.uid)
    );
    const unsubscribeMenu = onSnapshot(menuQuery, (snapshot) => {
      const items: MenuItem[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ id: docSnap.id, ...docSnap.data() } as MenuItem);
      });
      // Sort client-side by name for easy search
      items.sort((a, b) => a.name.localeCompare(b.name));
      setMenuItems(items);
      setIsLoading(false);
    }, (error) => {
      console.warn("Firestore menu items subscription failed. Falling back to local offline simulation.", error);
      loadLocalData();
    });

    // Listen to Tables
    const tablesQuery = query(
      collection(db, 'tables'),
      where('ownerId', '==', user.uid)
    );
    const unsubscribeTables = onSnapshot(tablesQuery, (snapshot) => {
      const tabs: Table[] = [];
      snapshot.forEach((docSnap) => {
        tabs.push({ id: docSnap.id, ...docSnap.data() } as Table);
      });
      tabs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setTables(tabs);
    }, (error) => {
      console.warn("Firestore tables subscription failed. Falling back to local offline simulation.", error);
      loadLocalData();
    });

    // Listen to Orders
    const ordersQuery = query(
      collection(db, 'orders'),
      where('ownerId', '==', user.uid)
    );
    const unsubscribeOrders = onSnapshot(ordersQuery, (snapshot) => {
      const ords: Order[] = [];
      snapshot.forEach((docSnap) => {
        ords.push({ id: docSnap.id, ...docSnap.data() } as Order);
      });
      // Sort orders descending by createdAt timestamp
      ords.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setOrders(ords);
    }, (error) => {
      console.warn("Firestore orders subscription failed. Falling back to local offline simulation.", error);
      loadLocalData();
    });

    return () => {
      unsubscribeMenu();
      unsubscribeTables();
      unsubscribeOrders();
    };
  }, [user.uid, usingLocalFallback]);

  // Clean-up expired tables periodically
  useEffect(() => {
    const checkTableExpiries = () => {
      const now = new Date();
      tables.forEach(async (table) => {
        if (table.expiresAt) {
          const expiryDate = new Date(table.expiresAt);
          if (now > expiryDate) {
            try {
              if (usingLocalFallback) {
                const storedTables = localStorage.getItem('qr_dine_tables');
                const allTables: Table[] = storedTables ? JSON.parse(storedTables) : [];
                const nextAllTables = allTables.filter(t => t.id !== table.id);
                localStorage.setItem('qr_dine_tables', JSON.stringify(nextAllTables));
                setTables(nextAllTables.filter(t => t.ownerId === user.uid));
              } else {
                await deleteDoc(doc(db, 'tables', table.id));
                const storedTables = localStorage.getItem('qr_dine_tables');
                const allTables: Table[] = storedTables ? JSON.parse(storedTables) : [];
                localStorage.setItem('qr_dine_tables', JSON.stringify(allTables.filter(t => t.id !== table.id)));
              }
              console.log(`Auto-cleaned expired table draft ${table.tableName}`);
            } catch (e) {
              console.warn("Could not auto-clean expired table document", e);
            }
          }
        }
      });
    };

    const interval = setInterval(checkTableExpiries, 20000); // run every 20s
    return () => clearInterval(interval);
  }, [tables, usingLocalFallback, user.uid]);

  // Handle Add Menu Item
  const handleAddMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setMenuError(null);

    if (!itemName.trim()) {
      setMenuError('Item name cannot be empty.');
      return;
    }
    if (itemPrice <= 0) {
      setMenuError('Price must be greater than zero.');
      return;
    }
    if (itemQuantity < 0) {
      setMenuError('Quantity cannot be negative.');
      return;
    }

    const payloadId = 'm_' + Math.random().toString(36).substring(2, 11);
    const payload = {
      id: payloadId,
      name: itemName.trim(),
      quantity: Number(itemQuantity),
      price: Number(itemPrice),
      description: itemDescription.trim(),
      ownerId: user.uid,
      createdAt: new Date().toISOString()
    };

    const syncLocalMenu = () => {
      try {
        const storedMenu = localStorage.getItem('qr_dine_menu_items');
        const allItems: MenuItem[] = storedMenu ? JSON.parse(storedMenu) : [];
        const nextAllItems = [...allItems.filter(i => i.id !== payloadId), payload];
        localStorage.setItem('qr_dine_menu_items', JSON.stringify(nextAllItems));
        if (usingLocalFallback) {
          const localItems = nextAllItems.filter(item => item.ownerId === user.uid);
          localItems.sort((a, b) => a.name.localeCompare(b.name));
          setMenuItems(localItems);
        }
      } catch (err) {
        console.error("Local sync error", err);
      }
    };

    if (usingLocalFallback) {
      syncLocalMenu();
      setItemName('');
      setItemDescription('');
      setItemPrice(150);
      setItemQuantity(50);
    } else {
      try {
        await setDoc(doc(db, 'menu_items', payloadId), payload);
        syncLocalMenu();
        // Reset fields
        setItemName('');
        setItemDescription('');
        setItemPrice(150);
        setItemQuantity(50);
      } catch (err) {
        console.warn("Firestore menu create error, failing back to local storage.", err);
        setUsingLocalFallback(true);
        syncLocalMenu();
        setItemName('');
        setItemDescription('');
        setItemPrice(150);
        setItemQuantity(50);
      }
    }
  };

  // handleDeleteMenuItem
  const handleDeleteMenuItem = async (itemId: string) => {
    const syncLocalDelete = () => {
      try {
        const storedMenu = localStorage.getItem('qr_dine_menu_items');
        const allItems: MenuItem[] = storedMenu ? JSON.parse(storedMenu) : [];
        const nextAllItems = allItems.filter(i => i.id !== itemId);
        localStorage.setItem('qr_dine_menu_items', JSON.stringify(nextAllItems));
        if (usingLocalFallback) {
          const localItems = nextAllItems.filter(item => item.ownerId === user.uid);
          localItems.sort((a, b) => a.name.localeCompare(b.name));
          setMenuItems(localItems);
        }
      } catch (err) {
        console.error(err);
      }
    };

    if (usingLocalFallback) {
      syncLocalDelete();
    } else {
      try {
        await deleteDoc(doc(db, 'menu_items', itemId));
        syncLocalDelete();
      } catch (err) {
        console.warn("Delete menu error, falling back locally", err);
        setUsingLocalFallback(true);
        syncLocalDelete();
      }
    }
  };

  // handleAddTable
  const handleAddTable = async (e: React.FormEvent) => {
    e.preventDefault();
    setTableError(null);

    if (!tableName.trim()) {
      setTableError('Table descriptor name required.');
      return;
    }

    const cleanTableName = tableName.trim();
    
    // Process custom table/desk code ID or fallback to standard auto-generation
    let tableId = customTableId.trim().replace(/[^a-zA-Z0-9-_]/g, '');
    if (!tableId) {
      tableId = 't_' + Math.random().toString(36).substring(2, 9);
    } else {
      // Validate unique table ID to prevent collision/overwrites
      const isDuplicate = tables.some((t) => t.id === tableId);
      if (isDuplicate) {
        setTableError(`A table with ID "${tableId}" already exists. Please choose a different unique ID.`);
        return;
      }
    }
    
    let expiresAt: string | null = null;
    if (expiryOption !== 'permanent') {
      const now = new Date();
      if (expiryOption === '5min') now.setMinutes(now.getMinutes() + 5);
      else if (expiryOption === '30min') now.setMinutes(now.getMinutes() + 30);
      else if (expiryOption === '2hours') now.setHours(now.getHours() + 2);
      expiresAt = now.toISOString();
    }

    const payload = {
      id: tableId,
      tableName: cleanTableName,
      ownerId: user.uid,
      expiresAt,
      createdAt: new Date().toISOString()
    };

    const syncLocalTable = () => {
      try {
        const storedTables = localStorage.getItem('qr_dine_tables');
        const allTables: Table[] = storedTables ? JSON.parse(storedTables) : [];
        const nextAllTables = [...allTables.filter(t => t.id !== tableId), payload];
        localStorage.setItem('qr_dine_tables', JSON.stringify(nextAllTables));
        if (usingLocalFallback) {
          const localTables = nextAllTables.filter(t => t.ownerId === user.uid);
          localTables.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          setTables(localTables);
        }
      } catch (err) {
        console.error(err);
      }
    };

    if (usingLocalFallback) {
      syncLocalTable();
      setTableName('');
      setCustomTableId('');
      setExpiryOption('permanent');
    } else {
      try {
        await setDoc(doc(db, 'tables', tableId), payload);
        syncLocalTable();
        setTableName('');
        setCustomTableId('');
        setExpiryOption('permanent');
      } catch (err) {
        console.warn("Add table error, falling back", err);
        setUsingLocalFallback(true);
        syncLocalTable();
        setTableName('');
        setCustomTableId('');
        setExpiryOption('permanent');
      }
    }
  };

  // handleDeleteTable
  const handleDeleteTable = async (tableId: string) => {
    const syncLocalDeleteTable = () => {
      try {
        const storedTables = localStorage.getItem('qr_dine_tables');
        const allTables: Table[] = storedTables ? JSON.parse(storedTables) : [];
        const nextAllTables = allTables.filter(t => t.id !== tableId);
        localStorage.setItem('qr_dine_tables', JSON.stringify(nextAllTables));
        if (usingLocalFallback) {
          const localTables = nextAllTables.filter(t => t.ownerId === user.uid);
          localTables.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          setTables(localTables);
        }
      } catch (err) {
        console.error(err);
      }
    };

    if (usingLocalFallback) {
      syncLocalDeleteTable();
    } else {
      try {
        await deleteDoc(doc(db, 'tables', tableId));
        syncLocalDeleteTable();
      } catch (err) {
        console.warn("Delete table error", err);
        setUsingLocalFallback(true);
        syncLocalDeleteTable();
      }
    }
  };

  // handleOrderStatusChange
  const handleOrderStatusChange = async (orderId: string, nextStatus: OrderStatus) => {
    const syncLocalOrderStatus = () => {
      try {
        const storedOrders = localStorage.getItem('qr_dine_orders');
        const allOrders: Order[] = storedOrders ? JSON.parse(storedOrders) : [];
        const nextAllOrders = allOrders.map(o => {
          if (o.id === orderId) {
            return {
              ...o,
              status: nextStatus,
              updatedAt: new Date().toISOString()
            };
          }
          return o;
        });
        localStorage.setItem('qr_dine_orders', JSON.stringify(nextAllOrders));
        if (usingLocalFallback) {
          const localOrders = nextAllOrders.filter(o => o.ownerId === user.uid);
          localOrders.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          setOrders(localOrders);
        }
      } catch (err) {
        console.error(err);
      }
    };

    if (usingLocalFallback) {
      syncLocalOrderStatus();
    } else {
      const pathRef = `orders/${orderId}`;
      try {
        await updateDoc(doc(db, 'orders', orderId), {
          status: nextStatus,
          updatedAt: new Date().toISOString()
        });
        syncLocalOrderStatus();
      } catch (err) {
        console.warn("Update order status failed, using local storage fallback", err);
        setUsingLocalFallback(true);
        syncLocalOrderStatus();
      }
    }
  };

  // handleDeleteOrder
  const handleDeleteOrder = async (orderId: string) => {
    const syncLocalDeleteOrder = () => {
      try {
        const storedOrders = localStorage.getItem('qr_dine_orders');
        const allOrders: Order[] = storedOrders ? JSON.parse(storedOrders) : [];
        const nextAllOrders = allOrders.filter(o => o.id !== orderId);
        localStorage.setItem('qr_dine_orders', JSON.stringify(nextAllOrders));
        
        // Also update the in-memory orders state so it updates live on the screen
        setOrders(nextAllOrders.filter(o => o.ownerId === user.uid));
      } catch (err) {
        console.error("Local order delete error", err);
      }
    };

    if (usingLocalFallback) {
      syncLocalDeleteOrder();
    } else {
      try {
        await deleteDoc(doc(db, 'orders', orderId));
        // Also update local mirror to stay aligned
        syncLocalDeleteOrder();
      } catch (err) {
        console.warn("Delete order Firestore failed, falling back locally", err);
        setUsingLocalFallback(true);
        syncLocalDeleteOrder();
      }
    }
  };

  // Copy link helper
  const copyTableLink = (tableId: string) => {
    const url = `${window.location.origin}/?tableId=${tableId}`;
    navigator.clipboard.writeText(url);
    setCopiedId(tableId);
    setTimeout(() => setCopiedId(null), 2500);
  };

  // Sign out helper
  const handleLogout = () => {
    auth.signOut();
  };

  // Inline card delete confirmation overlay helper
  const deletingIdOrConfirm = (order: Order) => {
    if (deletingOrderId !== order.id) return null;
    return (
      <div className="absolute inset-0 bg-[#FFFFFF]/95 rounded-xl p-4 flex flex-col justify-center items-center text-center space-y-3 z-10">
        <Trash2 className="w-8 h-8 text-red-500 animate-pulse" />
        <span className="text-sm font-bold text-zinc-900 font-sans">Delete Order?</span>
        <p className="text-[11px] text-zinc-500 px-2 leading-relaxed font-sans">
          Are you sure you want to permanently delete order of table "{order.tableName}"? This action is irreversible.
        </p>
        <div className="flex gap-2 w-full mt-1">
          <button
            type="button"
            onClick={() => setDeletingOrderId(null)}
            className="flex-1 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-750 border border-zinc-200 rounded-lg text-xs font-bold cursor-pointer transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={async () => {
              setDeletingOrderId(null);
              await handleDeleteOrder(order.id);
            }}
            className="flex-1 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold cursor-pointer transition-colors"
          >
            Confirm
          </button>
        </div>
      </div>
    );
  };

  const pendingOrders = orders.filter(o => o.status === 'pending');
  const preparingOrders = orders.filter(o => o.status === 'preparing');
  const readyOrders = orders.filter(o => o.status === 'ready');

  return (
    <div id="admin_panel_viewport" className="w-full max-w-6xl mx-auto space-y-6">
      
      {/* Top Deck Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-zinc-200 shadow-xs">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-emerald-50 rounded-xl text-emerald-600 border border-emerald-100">
            <ChefHat className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-zinc-900 tracking-tight flex items-center gap-2">
              {restaurantName}
            </h1>
            <div className="flex flex-wrap items-center gap-2 mt-1">
              <span className="text-xs text-zinc-400 font-mono">Admin: {user.email}</span>
              <span className="text-zinc-300 font-mono">|</span>
              {usingLocalFallback ? (
                <div className="flex items-center gap-2 bg-amber-50 text-amber-800 border border-amber-200/60 px-2.5 py-0.5 rounded-full text-[10px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                  <span>Offline Local Sandbox</span>
                  <button 
                    onClick={handleTryReconnectLive}
                    className="ml-1 text-[9px] text-amber-950 bg-amber-200/70 hover:bg-amber-200 px-2 py-0.5 rounded-md transition-colors uppercase tracking-wider font-extrabold cursor-pointer border border-amber-300/40"
                  >
                    Sync & Go Live
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 bg-emerald-50 text-emerald-800 border border-emerald-100 px-2.5 py-0.5 rounded-full text-[10px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  <span>Cloud DB Connected</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Dashboard statistics */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Tabs Control group */}
          <div className="bg-zinc-100 p-1 rounded-xl flex border border-zinc-200">
            <button
              onClick={() => setActiveTab('orders')}
              className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer transition-all ${activeTab === 'orders' ? 'bg-white text-emerald-650 shadow-xs' : 'text-zinc-500 hover:text-zinc-900'}`}
            >
              <ListOrdered className="w-3.5 h-3.5" />
              Live Orders
              {pendingOrders.length > 0 && (
                <span className="flex-shrink-0 w-4 h-4 bg-red-500 text-white text-[10px] rounded-full flex items-center justify-center font-bold">
                  {pendingOrders.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('menu')}
              className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer transition-all ${activeTab === 'menu' ? 'bg-white text-emerald-650 shadow-xs' : 'text-zinc-500 hover:text-zinc-900'}`}
            >
              <UtensilsCrossed className="w-3.5 h-3.5" />
              Manage Menu
            </button>
            <button
              onClick={() => setActiveTab('tables')}
              className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer transition-all ${activeTab === 'tables' ? 'bg-white text-emerald-650 shadow-xs' : 'text-zinc-500 hover:text-zinc-900'}`}
            >
              <QrCode className="w-3.5 h-3.5" />
              QR Codes ({tables.length})
            </button>
          </div>

          <button
            onClick={handleLogout}
            title="Log Out"
            className="p-2 ml-1 hover:bg-zinc-100 text-zinc-400 hover:text-red-500 rounded-xl cursor-pointer transition-colors"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-24 bg-white rounded-2xl border border-zinc-200 shadow-2xs space-y-4">
          <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-sm font-medium text-zinc-500">Retrieving restaurant logs...</p>
        </div>
      ) : (
        <AnimatePresence mode="wait">
          
          {/* TAB 1: LIVE ORDERS DASHBOARD */}
          {activeTab === 'orders' && (
            <motion.div
              key="orders_tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              {/* Order board status columns */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* 1. Column: PENDING */}
                <div className="bg-[#FFFFFF] p-5 rounded-2xl border border-zinc-200/95 space-y-4 shadow-2xs">
                  <div className="flex items-center justify-between border-b border-[#F4F4F5] pb-3">
                    <h3 className="text-xs font-bold text-zinc-550 uppercase tracking-widest flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
                      Pending Orders
                    </h3>
                    <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-100">
                      {pendingOrders.length}
                    </span>
                  </div>

                  <div className="space-y-4 overflow-y-auto max-h-[600px] pr-1">
                    {pendingOrders.length === 0 ? (
                      <div className="text-center py-16 text-zinc-400 bg-zinc-50 border border-dashed border-zinc-200 rounded-xl">
                        <AlertCircle className="w-8 h-8 mx-auto mb-2 opacity-50 text-zinc-400" />
                        <p className="text-xs">No pending food orders.</p>
                      </div>
                    ) : (
                      pendingOrders.map(order => (
                        <div key={order.id} className="bg-white border border-zinc-200 rounded-xl p-4 shadow-2xs hover:shadow-xs transition-shadow relative overflow-hidden">
                          {/* Card delete confirmation overlay */}
                          {deletingIdOrConfirm(order)}

                          <div className="flex items-start justify-between mb-3">
                            <div>
                              <h4 className="font-bold text-zinc-900 text-sm tracking-tight">{order.tableName}</h4>
                              <p className="text-[10px] text-zinc-400 font-mono">By {order.customerName}</p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setDeletingOrderId(order.id)}
                                title="Delete Order"
                                className="p-1 text-zinc-300 hover:text-red-500 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                              <span className="text-[10px] text-amber-700 font-mono bg-amber-55/15 px-2 py-0.5 rounded font-bold uppercase tracking-wider">
                                Pending
                              </span>
                            </div>
                          </div>

                          <div className="divide-y divide-zinc-100 mb-4">
                            {order.items.map((item, idx) => (
                              <div key={idx} className="py-2 flex items-center justify-between text-xs text-zinc-600">
                                <span>{item.name} <strong className="text-zinc-400 font-normal font-mono">x{item.quantity}</strong></span>
                                <span className="font-mono text-zinc-555">{item.price * item.quantity} BDT</span>
                              </div>
                            ))}
                          </div>

                          <div className="border-t border-zinc-100 pt-3 flex items-center justify-between mb-3 text-xs">
                            <span className="text-zinc-400 font-medium">Payable:</span>
                            <span className="font-bold text-zinc-900 font-mono text-sm">{order.totalPrice} ৳</span>
                          </div>

                          <button
                            onClick={() => handleOrderStatusChange(order.id, 'preparing')}
                            className="w-full flex items-center justify-center gap-1.5 bg-emerald-500 hover:bg-emerald-600 cursor-pointer text-white text-xs font-bold py-2.5 px-3 rounded-lg transition-colors shadow-2xs"
                          >
                            <ChefHat className="w-3.5 h-3.5" /> Start Preparing
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* 2. Column: PREPARING */}
                <div className="bg-[#FFFFFF] p-5 rounded-2xl border border-zinc-200/95 space-y-4 shadow-2xs">
                  <div className="flex items-center justify-between border-b border-[#F4F4F5] pb-3">
                    <h3 className="text-xs font-bold text-zinc-555 uppercase tracking-widest flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse"></span>
                      Kitchen Cooking
                    </h3>
                    <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-100">
                      {preparingOrders.length}
                    </span>
                  </div>

                  <div className="space-y-4 overflow-y-auto max-h-[600px] pr-1">
                    {preparingOrders.length === 0 ? (
                      <div className="text-center py-16 text-zinc-400 bg-zinc-50 border border-dashed border-zinc-200 rounded-xl">
                        <ChefHat className="w-8 h-8 mx-auto mb-2 opacity-30 text-zinc-450" />
                        <p className="text-xs">No active kitchen orders.</p>
                      </div>
                    ) : (
                      preparingOrders.map(order => (
                        <div key={order.id} className="bg-white border border-zinc-200 rounded-xl p-4 shadow-2xs hover:shadow-xs transition-shadow relative overflow-hidden">
                          {/* Card delete confirmation overlay */}
                          {deletingIdOrConfirm(order)}

                          <div className="flex items-start justify-between mb-3">
                            <div>
                              <h4 className="font-bold text-zinc-900 text-sm tracking-tight">{order.tableName}</h4>
                              <p className="text-[10px] text-zinc-400 font-mono">By {order.customerName}</p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setDeletingOrderId(order.id)}
                                title="Delete Order"
                                className="p-1 text-zinc-300 hover:text-red-500 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                              <span className="text-[10px] text-blue-700 bg-blue-55/15 px-2 py-0.5 rounded font-bold uppercase tracking-wider animate-pulse">
                                Preparing
                              </span>
                            </div>
                          </div>

                          <div className="divide-y divide-zinc-100 mb-4">
                            {order.items.map((item, idx) => (
                              <div key={idx} className="py-2 flex items-center justify-between text-xs text-zinc-600">
                                <span>{item.name} <strong className="text-zinc-400 font-normal font-mono">x{item.quantity}</strong></span>
                                <span className="font-mono text-zinc-555">{item.price * item.quantity} BDT</span>
                              </div>
                            ))}
                          </div>

                          <div className="border-t border-zinc-100 pt-3 flex items-center justify-between mb-3 text-xs">
                            <span className="text-zinc-400 font-medium font-mono">Total Price:</span>
                            <span className="font-bold text-zinc-900 font-mono text-sm">{order.totalPrice} ৳</span>
                          </div>

                          <button
                            onClick={() => handleOrderStatusChange(order.id, 'ready')}
                            className="w-full flex items-center justify-center gap-1.5 bg-zinc-900 hover:bg-zinc-800 cursor-pointer text-white text-xs font-bold py-2.5 px-3 rounded-lg transition-colors shadow-2xs"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-450" /> Mark Ready
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* 3. Column: READY */}
                <div className="bg-[#FFFFFF] p-5 rounded-2xl border border-zinc-200/95 space-y-4 shadow-2xs">
                  <div className="flex items-center justify-between border-b border-[#F4F4F5] pb-3">
                    <h3 className="text-xs font-bold text-zinc-555 uppercase tracking-widest flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                      Ready to Serve
                    </h3>
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-100">
                      {readyOrders.length}
                    </span>
                  </div>

                  <div className="space-y-4 overflow-y-auto max-h-[600px] pr-1">
                    {readyOrders.length === 0 ? (
                      <div className="text-center py-16 text-zinc-400 bg-zinc-50 border border-dashed border-zinc-200 rounded-xl">
                        <CheckCircle2 className="w-8 h-8 mx-auto mb-2 opacity-20 text-zinc-400" />
                        <p className="text-xs">No orders waiting lookup.</p>
                      </div>
                    ) : (
                      readyOrders.map(order => (
                        <div key={order.id} className="bg-white border border-zinc-200 rounded-xl p-4 shadow-2xs hover:shadow-xs transition-shadow relative overflow-hidden">
                          {/* Card delete confirmation overlay */}
                          {deletingIdOrConfirm(order)}

                          <div className="flex items-start justify-between mb-3">
                            <div>
                              <h4 className="font-bold text-zinc-900 text-sm tracking-tight">{order.tableName}</h4>
                              <p className="text-[10px] text-zinc-400 font-mono">By {order.customerName}</p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setDeletingOrderId(order.id)}
                                title="Delete Order"
                                className="p-1 text-zinc-300 hover:text-red-500 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                              <span className="text-[10px] text-emerald-700 bg-emerald-55/15 px-2 py-0.5 rounded font-bold uppercase tracking-wider">
                                Ready
                              </span>
                            </div>
                          </div>

                          <div className="divide-y divide-zinc-100 mb-4 opacity-75">
                            {order.items.map((item, idx) => (
                              <div key={idx} className="py-2 flex items-center justify-between text-xs text-zinc-600">
                                <span>{item.name} <strong className="text-zinc-400 font-normal font-mono">x{item.quantity}</strong></span>
                                <span className="font-mono text-zinc-555">{item.price * item.quantity} BDT</span>
                              </div>
                            ))}
                          </div>

                          <div className="border-t border-zinc-100 pt-3 flex items-center justify-between mb-3 text-xs">
                            <span className="text-zinc-400 font-medium font-mono">Claim Amount:</span>
                            <span className="font-bold text-zinc-900 font-mono text-sm">{order.totalPrice} ৳</span>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setDeletingOrderId(order.id);
                            }}
                            className="w-full flex items-center justify-center gap-1 bg-zinc-100 hover:bg-zinc-200 cursor-pointer text-zinc-600 text-xs font-bold py-2.5 px-3 rounded-lg transition-colors border border-zinc-200 shadow-3xs"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-zinc-455" /> Clear Served Order
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 2: MENU ITEMS MANAGEMENT */}
          {activeTab === 'menu' && (
            <motion.div
              key="menu_tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fade-in"
            >
              {/* Form to Add New Menu Item */}
              <div className="bg-white p-6 rounded-2xl border border-zinc-200/90 shadow-2xs h-fit">
                <h3 className="font-bold text-zinc-900 mb-4 flex items-center gap-2.5">
                  <Plus className="w-5 h-5 text-emerald-500" />
                  Add Menu Item
                </h3>

                {menuError && (
                  <div className="mb-4 text-xs font-semibold text-red-655 bg-red-50 p-3 rounded-lg border border-red-100/50 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>{menuError}</span>
                  </div>
                )}

                <form onSubmit={handleAddMenuItem} className="space-y-4">
                  <div>
                    <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1.5">
                      Item Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Cheese Kacchi Biryani"
                      value={itemName}
                      onChange={(e) => setItemName(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/15 focus:border-emerald-500 transition-colors text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1.5">
                        Price (BDT) *
                      </label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={itemPrice}
                        onChange={(e) => setItemPrice(Number(e.target.value))}
                        className="w-full px-3.5 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/15 focus:border-emerald-500 transition-colors text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1.5">
                        Stock / Quantity *
                      </label>
                      <input
                        type="number"
                        min="0"
                        required
                        value={itemQuantity}
                        onChange={(e) => setItemQuantity(Number(e.target.value))}
                        className="w-full px-3.5 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/15 focus:border-emerald-500 transition-colors text-sm font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1.5">
                      Description *
                    </label>
                    <textarea
                      required
                      rows={3}
                      placeholder="e.g. Traditional long-grain Basmati rice cooked with layered mutton, loaded with premium spices and rich cheese toppings."
                      value={itemDescription}
                      onChange={(e) => setItemDescription(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/15 focus:border-emerald-500 transition-colors text-sm resize-none"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-xl cursor-pointer transition-colors text-sm shadow-2xs flex items-center justify-center gap-1"
                  >
                    <Plus className="w-4 h-4" /> Save MenuItem
                  </button>
                </form>
              </div>

              {/* Menu List */}
              <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-zinc-200/90 shadow-2xs">
                <h3 className="font-bold text-zinc-900 mb-4 pb-2 border-b border-zinc-150 flex justify-between items-center">
                  <span>Active Food Menu</span>
                  <span className="text-xs bg-zinc-100 text-zinc-500 font-mono px-2 py-0.5 rounded border border-zinc-200">{menuItems.length} items</span>
                </h3>

                {menuItems.length === 0 ? (
                  <div className="text-center py-24 text-zinc-400">
                    <UtensilsCrossed className="w-12 h-12 mx-auto mb-3 opacity-30 text-zinc-400" />
                    <p className="text-sm font-bold text-zinc-700">Your Menu is empty.</p>
                    <p className="text-xs mt-1 text-zinc-450">Fill out the left form to add delicious foods to the dine-in list!</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {menuItems.map((item) => (
                      <div key={item.id} className="border border-zinc-200 rounded-xl p-4 hover:border-emerald-350 shadow-3xs group flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 bg-neutral-50/25">
                        <div>
                          <div className="flex items-start justify-between gap-1.5">
                            <h4 className="font-bold text-zinc-900 text-sm group-hover:text-emerald-605 transition-colors leading-tight">
                              {item.name}
                            </h4>
                            <span className="font-extrabold text-zinc-900 font-mono text-xs shrink-0 bg-zinc-100/80 px-2 py-0.5 rounded border border-zinc-200/60">
                              {item.price} ৳
                            </span>
                          </div>

                          <p className="text-xs text-zinc-400 mt-1.5 line-clamp-2 leading-relaxed">
                            {item.description}
                          </p>
                        </div>

                        <div className="flex items-center justify-between mt-4 pt-3 border-t border-zinc-105">
                          <span className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full border ${item.quantity > 0 ? 'bg-emerald-50 text-emerald-800 border-emerald-100' : 'bg-red-50 text-red-800 border-red-100'}`}>
                            {item.quantity > 0 ? `Stock: ${item.quantity}` : 'Sold out'}
                          </span>

                          <button
                            onClick={() => handleDeleteMenuItem(item.id)}
                            className="p-1.5 bg-zinc-100 hover:bg-red-50 text-zinc-400 hover:text-red-600 border border-zinc-200 rounded-lg cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* TAB 3: TABLES & QR CODES GENERATION */}
          {activeTab === 'tables' && (
            <motion.div
              key="tables_tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fade-in"
            >
              {/* Table creation Form */}
              <div className="bg-white p-6 rounded-2xl border border-zinc-200 shadow-sm h-fit">
                <h3 className="font-bold text-zinc-900 mb-4 flex items-center gap-2">
                  <QrCode className="w-5 h-5 text-emerald-500" />
                  Generate QR / Table ID
                </h3>

                {tableError && (
                  <div className="mb-4 text-xs font-semibold text-red-600 bg-red-50 p-3 rounded-lg border border-red-100 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>{tableError}</span>
                  </div>
                )}

                <form onSubmit={handleAddTable} className="space-y-4">
                  <div>
                    <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1">
                      Table Name / Number *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Table 4, Poolside, Deck B"
                      value={tableName}
                      onChange={(e) => setTableName(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/15 focus:border-emerald-500 transition-colors text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1">
                      Custom Table ID / Code (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. pool-4 (leave blank for random)"
                      value={customTableId}
                      onChange={(e) => setCustomTableId(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/15 focus:border-emerald-500 transition-colors text-sm font-mono"
                    />
                    <p className="text-[10px] text-zinc-400 mt-1">
                      Enables a human-readable custom code instead of an auto-generated tracking code. Only letters, numbers, dashes, and underscores allowed.
                    </p>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1">
                      Code Validity / Custom Expiry *
                    </label>
                    <select
                      value={expiryOption}
                      onChange={(e: any) => setExpiryOption(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/15 focus:border-emerald-500 transition-colors text-sm cursor-pointer font-medium text-zinc-700"
                    >
                      <option value="permanent">Permanent QR Code (Recommended)</option>
                      <option value="5min">Temporary Session (Expires in 5 Mins - Dev Testing)</option>
                      <option value="30min">Timed Code (Expires in 30 Minutes)</option>
                      <option value="2hours">Dine-in Normal Cycle (Expires in 2 Hours)</option>
                    </select>
                    <p className="text-[10px] text-zinc-400 mt-1">
                      Timed codes are automatically deleted and retired when they timeout, helping keep tables secure.
                    </p>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-xl cursor-pointer transition-colors text-sm shadow-2xs flex items-center justify-center gap-1"
                  >
                    <Plus className="w-4 h-4" /> Create QR Code
                  </button>
                </form>
              </div>

              {/* Table List Visualizer */}
              <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-zinc-200 shadow-sm">
                <h3 className="font-bold text-zinc-900 mb-6 pb-2 border-b border-zinc-150">
                  Active Table Codes & Portals ({tables.length})
                </h3>

                {tables.length === 0 ? (
                  <div className="text-center py-24 text-zinc-400">
                    <QrCode className="w-12 h-12 mx-auto mb-3 opacity-30 text-zinc-400" />
                    <p className="text-sm font-semibold font-sans text-zinc-700">No tables mapped yet.</p>
                    <p className="text-xs mt-1 text-zinc-450">Generate a table on the left; print/share its QR to enable ordering.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {tables.map((table) => {
                      const dineInLink = `${window.location.origin}/?tableId=${table.id}`;
                      const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(dineInLink)}`;
                      
                      const now = new Date();
                      const timeLeft = table.expiresAt
                        ? Math.max(0, Math.floor((new Date(table.expiresAt).getTime() - now.getTime()) / 1000 / 60))
                        : null;

                      return (
                        <div key={table.id} className="border border-zinc-200 rounded-2xl p-5 hover:shadow-xs transition-shadow bg-zinc-50/25 flex flex-col justify-between">
                          <div>
                            <div className="flex items-center justify-between mb-4 border-b border-zinc-100 pb-3">
                              <div>
                                <h4 className="font-bold text-zinc-900 text-sm">{table.tableName}</h4>
                                <span className="text-[10px] text-zinc-400 font-mono uppercase tracking-wider">ID: {table.id}</span>
                              </div>
                              <button
                                onClick={() => handleDeleteTable(table.id)}
                                className="p-1.5 hover:bg-red-50 text-zinc-400 hover:text-red-600 rounded-lg cursor-pointer transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>

                            {/* Centered QR code container */}
                            <div className="flex flex-col items-center justify-center p-3 bg-white border border-zinc-150 rounded-xl shadow-3xs mb-4">
                              <img
                                src={qrUrl}
                                alt={`QR Code for ${table.tableName}`}
                                className="w-40 h-40 object-contain referrerPolicy='no-referrer'"
                              />
                              <span className="text-[9px] text-[#222] font-mono tracking-wider font-bold mt-2">DÉSK CODE ◈ SCAN MENU</span>
                            </div>

                            {/* Expiry Details */}
                            <div className="flex items-center gap-1.5 text-xs text-zinc-650 mb-4 bg-zinc-100 p-2.5 rounded-lg border border-zinc-200/50">
                              <Clock className="w-3.5 h-3.5 text-zinc-400" />
                              <span>
                                {table.expiresAt ? (
                                  timeLeft && timeLeft > 0 ? (
                                    <strong className="text-emerald-700 font-semibold font-mono">Expires in {timeLeft}m</strong>
                                  ) : (
                                    <strong className="text-red-650 font-semibold font-mono">Expired session</strong>
                                  )
                                ) : (
                                  <strong className="text-zinc-600 font-semibold">Permanent QR Link</strong>
                                )}
                              </span>
                            </div>
                          </div>

                          {/* Quick Actions Footer */}
                          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-zinc-100">
                            {/* Copy button */}
                            <button
                              onClick={() => copyTableLink(table.id)}
                              className="flex flex-col items-center justify-center py-2 px-1 bg-white hover:bg-zinc-50 border border-zinc-200 rounded-xl text-zinc-600 text-[10px] font-semibold cursor-pointer transition-colors"
                            >
                              <Copy className="w-4.5 h-4.5 mb-1 text-zinc-405" />
                              {copiedId === table.id ? 'Copied!' : 'Copy Link'}
                            </button>

                            {/* Print/Download QR button */}
                            <a
                              href={qrUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="flex flex-col items-center justify-center py-2 px-1 bg-white hover:bg-zinc-50 border border-zinc-200 rounded-xl text-zinc-650 text-[10px] font-semibold cursor-pointer transition-colors"
                            >
                              <Share2 className="w-4.5 h-4.5 mb-1 text-zinc-405" />
                              Save Image
                            </a>

                            {/* Direct Open */}
                            <a
                              href={`/?tableId=${table.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="flex flex-col items-center justify-center py-2 px-1 bg-emerald-500 hover:bg-emerald-650 rounded-xl text-white text-[10px] font-bold cursor-pointer transition-colors shadow-3xs"
                            >
                              <ExternalLink className="w-4.5 h-4.5 mb-1 text-white" />
                              Dine-In Tab
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          )}

        </AnimatePresence>
      )}

    </div>
  );
}
