import { useState, useEffect } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth } from './firebase';
import AuthContainer from './components/AuthContainer';
import AdminPanel from './components/AdminPanel';
import CustomerPanel from './components/CustomerPanel';
import { 
  UtensilsCrossed, 
  ChefHat, 
  QrCode, 
  Database, 
  Layers,
  Sparkles,
  Info
} from 'lucide-react';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  
  // App routing/mode state: 'home' | 'admin' | 'customer'
  const [appMode, setAppMode] = useState<'home' | 'admin' | 'customer'>('home');
  const [urlTableId, setUrlTableId] = useState<string | null>(null);

  // Parse TableID from URL Query on Mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tableId = params.get('tableId');
    if (tableId) {
      setUrlTableId(tableId);
      setAppMode('customer'); // Route directly to customer panel for scanned QR seat
    }
  }, []);

  // Listen to Auth State
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthChecked(true);
    });
    return () => unsubscribe();
  }, []);

  // Mode select logic helper
  const handleSelectAdminMode = () => {
    setAppMode('admin');
  };

  const handleSelectCustomerMode = () => {
    setAppMode('customer');
  };

  const handleReturnHome = () => {
    // If we originally entered via URL scanned table, keep it or wipe query on reset
    setAppMode('home');
    if (urlTableId) {
      // Clear URL params without reloading page to return to normal home selection
      window.history.pushState({}, '', window.location.pathname);
      setUrlTableId(null);
    }
  };

  return (
    <div id="app_viewport" className="min-h-screen bg-[#F4F4F5] flex flex-col justify-between font-sans antialiased text-zinc-900">
      
      {/* Absolute top global selector bar to toggle nodes easily in the client workspace */}
      <nav id="app_global_bar" className="w-full bg-[#FCFCFD] border-b border-zinc-200/80 py-3.5 px-6 shadow-xs flex items-center justify-between sticky top-0 z-40">
        <div 
          onClick={handleReturnHome} 
          className="flex items-center gap-2.5 cursor-pointer group hover:opacity-90 transition-opacity"
        >
          <div className="w-8 h-8 bg-emerald-500 text-white rounded-lg flex items-center justify-center font-extrabold shadow-sm transition-all group-hover:scale-105">
            <span className="text-sm">◈</span>
          </div>
          <span className="font-extrabold text-[#111] tracking-tight text-sm uppercase flex items-center gap-1.5">
            QuickScan Dine <span className="text-[10px] font-medium tracking-normal text-zinc-400 capitalize bg-zinc-150 px-1.5 py-0.5 rounded">v2</span>
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Quick mode switches to make browser sandbox testing flawless */}
          <span className="text-[10px] text-zinc-400 font-mono font-bold hidden sm:inline">WORKSPACE VIEWS:</span>
          
          <button
            onClick={() => {
              setAppMode('customer');
            }}
            className={`px-3 py-1.5 text-[10px] sm:text-xs font-bold rounded-lg transition-all cursor-pointer border ${appMode === 'customer' ? 'bg-emerald-50 text-emerald-800 border-emerald-200/80 shadow-xs' : 'bg-transparent border-transparent text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100'}`}
          >
            Dine-In Customer View
          </button>
          
          <button
            onClick={() => {
              setAppMode('admin');
            }}
            className={`px-3 py-1.5 text-[10px] sm:text-xs font-bold rounded-lg transition-all cursor-pointer border ${appMode === 'admin' ? 'bg-emerald-50 text-emerald-800 border-emerald-200/80 shadow-xs' : 'bg-transparent border-transparent text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100'}`}
          >
            Restaurant Admin Panel
          </button>
        </div>
      </nav>

      {/* Main Container Workspace */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 py-8 flex flex-col items-center justify-center">
        
        {!authChecked ? (
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-xs text-zinc-400 font-mono">Initializing Firestore Auth context...</p>
          </div>
        ) : (
          <div className="w-full">
            
            {/* 1. APP ENTRY / LANDING SELECTION PANEL */}
            {appMode === 'home' && (
              <div className="max-w-2xl mx-auto text-center space-y-10 py-8">
                
                {/* Hero Headers */}
                <div className="space-y-4 animate-fade-in">
                  <div className="inline-flex items-center gap-1.5 bg-emerald-55/15 border border-emerald-250/30 px-3.5 py-1.5 rounded-full text-xs font-semibold text-emerald-800">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Instant Live Menu Synced via Firestore DB</span>
                  </div>
                  <h1 className="text-3xl sm:text-4xl font-extrabold text-zinc-950 tracking-tight leading-tight font-sans">
                    Power Your Restaurant Tables with <br className="hidden sm:inline" />
                    <span className="text-emerald-500">Instant QR Code</span> Ordering
                  </h1>
                  <p className="text-zinc-500 text-sm max-w-lg mx-auto leading-relaxed">
                    A dual-surface ordering ecosystem. Generate custom timed or permanent QR codes for physical tables, and manage menus or live order kitchens concurrently.
                  </p>
                </div>

                {/* Modes Bento Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
                  
                  {/* Card 1: Customer dine-in card */}
                  <div 
                    onClick={handleSelectCustomerMode}
                    className="bg-white border border-zinc-200/90 rounded-2xl p-6 text-start shadow-xs hover:shadow-sm hover:border-emerald-500 cursor-pointer transition-all duration-300 hover:-translate-y-1 group"
                  >
                    <div className="w-10 h-10 bg-zinc-100 text-zinc-800 rounded-xl flex items-center justify-center mb-4 group-hover:bg-emerald-500 group-hover:text-white transition-all duration-300">
                      <QrCode className="w-5 h-5" />
                    </div>
                    <h3 className="font-bold text-zinc-900 text-md group-hover:text-emerald-600 transition-colors">Dine-In Customer</h3>
                    <p className="text-xs text-zinc-400 mt-2 leading-relaxed">
                      Enter unique Table ID or simulate scanning a tabletop QR code. Browse food descriptions, assemble carts, and track kitchen preparation statuses.
                    </p>
                  </div>

                  {/* Card 2: Restuarant owner admin portal card */}
                  <div 
                    onClick={handleSelectAdminMode}
                    className="bg-white border border-zinc-200/90 rounded-2xl p-6 text-start shadow-xs hover:shadow-sm hover:border-emerald-500 cursor-pointer transition-all duration-300 hover:-translate-y-1 group"
                  >
                    <div className="w-10 h-10 bg-zinc-100 text-zinc-800 rounded-xl flex items-center justify-center mb-4 group-hover:bg-emerald-500 group-hover:text-white transition-all duration-300">
                      <ChefHat className="w-5 h-5" />
                    </div>
                    <h3 className="font-bold text-zinc-900 text-md group-hover:text-emerald-600 transition-colors">Restaurant Admin</h3>
                    <p className="text-xs text-zinc-400 mt-2 leading-relaxed">
                      Register your restaurant. Edit food items with custom BDT pricing, output custom timed or permanent tabletop QR codes, and fulfill active orders in real-time.
                    </p>
                  </div>

                </div>

                <div className="bg-emerald-50/15 border border-emerald-200/30 rounded-xl p-4 text-xs text-zinc-550 max-w-md mx-auto flex items-start gap-2.5 text-start leading-relaxed">
                  <Info className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Developer tip:</strong> Enter standard Admin Mode, create a table QR code card, and click the direct <strong>Dine-In Tab</strong> button to launch side-by-side order testing instantly.
                  </span>
                </div>

              </div>
            )}

            {/* 2. ADMIN PORTAL MODE */}
            {appMode === 'admin' && (
              <div className="w-full">
                {user ? (
                  <AdminPanel user={user} />
                ) : (
                  <AuthContainer />
                )}
              </div>
            )}

            {/* 3. DINE-IN CUSTOMER MODE */}
            {appMode === 'customer' && (
              <div className="w-full">
                <CustomerPanel initialTableId={urlTableId} />
              </div>
            )}

          </div>
        )}

      </main>

      {/* Humble Aesthetic Footer */}
      <footer id="app_unified_footer" className="w-full bg-white border-t border-gray-100 py-4 text-center text-[10px] text-gray-400 font-mono tracking-wider">
        <span>© 2026 QR-CODE FOOD ORDERING • ZERO-TRUST SECURED BY FIRESTORE ENTERPRISE</span>
      </footer>

    </div>
  );
}
