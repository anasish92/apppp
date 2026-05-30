import React, { useState } from 'react';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signInWithPopup, 
  GoogleAuthProvider 
} from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { LogIn, UserPlus, ShieldAlert, Sparkles } from 'lucide-react';

export default function AuthContainer() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [restaurantName, setRestaurantName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      if (password.length < 6) {
        throw new Error('Password must be at least 6 characters.');
      }
      
      if (isLogin) {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        // Sign Up
        if (!restaurantName.trim()) {
          throw new Error('Please enter your restaurant name.');
        }
        const userCred = await createUserWithEmailAndPassword(auth, email, password);
        const signedUser = userCred.user;
        try {
          await setDoc(doc(db, 'profiles', signedUser.uid), {
            uid: signedUser.uid,
            restaurantName: restaurantName.trim(),
            createdAt: new Date().toISOString()
          });
        } catch (dbErr) {
          console.warn("Could not save restaurant profile in cloud, falling back locally.", dbErr);
        }
        localStorage.setItem(`restaurant_name_${signedUser.uid}`, restaurantName);
      }
    } catch (err: any) {
      console.error('Auth error', err);
      let errMsg = err.message || 'An error occurred during authentication.';
      const errCode = err.code || '';

      if (errCode === 'auth/user-not-found' || errCode === 'auth/wrong-password') {
        errMsg = 'Invalid email or password credentials.';
      } else if (errCode === 'auth/email-already-in-use') {
        errMsg = 'An account with this email already exists.';
      } else if (errCode === 'auth/weak-password' || errMsg.includes('weak-password') || errMsg.includes('Password should be at least')) {
        errMsg = 'Password must be at least 6 characters.';
      } else if (errCode === 'auth/invalid-email') {
        errMsg = 'Please enter a valid email address.';
      } else if (errCode === 'auth/operation-not-allowed' || errMsg.includes('operation-not-allowed')) {
        errMsg = "Email/Password sign-in method is currently disabled. Please go to your Firebase Console -> Authentication -> Sign-in method, click 'Add new provider', select 'Email/Password' and enable it.";
      }
      setError(errMsg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    setError(null);
    setIsLoading(true);
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (err: any) {
      console.error('Google auth error', err);
      setError(err.message || 'Failed to sign in with Google.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div id="auth_container_root" className="w-full max-w-md mx-auto bg-white border border-gray-100 rounded-2xl shadow-xl overflow-hidden p-8">
      <div className="text-center mb-8">
        <div className="inline-flex items-center justify-center w-12 h-12 bg-amber-500 text-white rounded-full mb-4 shadow-md">
          <Sparkles className="w-6 h-6" />
        </div>
        <h2 className="text-2xl font-bold text-gray-900 tracking-tight">
          {isLogin ? 'Restaurant Admin Portal' : 'Create Admin Account'}
        </h2>
        <p className="text-gray-500 text-sm mt-1">
          {isLogin ? 'Manage your menu, generate QR codes, and fulfill live orders' : 'Get started to power your physical tables with direct QR ordering'}
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-3 bg-red-50 text-red-700 text-sm p-4 rounded-xl mb-6 border border-red-100 animate-pulse">
          <ShieldAlert className="w-5 h-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleEmailAuth} className="space-y-4">
        {!isLogin && (
          <div>
            <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
              Restaurant Name *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Gourmet Garden"
              value={restaurantName}
              onChange={(e) => setRestaurantName(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-colors"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
            Admin Email Address *
          </label>
          <input
            type="email"
            required
            placeholder="admin@restaurant.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-colors"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
            Password *
          </label>
          <input
            type="password"
            required
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-colors"
          />
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="w-full flex items-center justify-center gap-2 bg-gray-900 hover:bg-gray-800 text-white font-semibold py-3 px-4 rounded-xl cursor-pointer disabled:opacity-50 transition-colors mt-2 text-sm shadow-md"
        >
          {isLogin ? (
            <>
              <LogIn className="w-4 h-4" /> Sign In securely
            </>
          ) : (
            <>
              <UserPlus className="w-4 h-4" /> Register Restaurant
            </>
          )}
        </button>
      </form>

      <div className="relative my-6 text-center">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-gray-200"></div>
        </div>
        <span className="relative bg-white px-4 text-xs text-gray-400 font-semibold uppercase tracking-widest">
          Or connecting with
        </span>
      </div>

      <button
        onClick={handleGoogleAuth}
        disabled={isLoading}
        className="w-full flex items-center justify-center gap-3 bg-white hover:bg-gray-50 border border-gray-200 text-gray-700 font-medium py-3 px-4 rounded-xl cursor-pointer transition-colors text-sm shadow-sm"
      >
        <svg className="w-5 h-5" viewBox="0 0 24 24">
          <path
            fill="#EA4335"
            d="M12 5.04c1.66 0 3.2.57 4.38 1.69l3.27-3.27C17.65 1.58 15.01 1 12 1 7.37 1 3.42 3.66 1.51 7.54l3.86 3C6.31 7.55 8.92 5.04 12 5.04z"
          />
          <path
            fill="#4285F4"
            d="M23.49 12.27c0-.81-.07-1.59-.2-2.35H12v4.51h6.47c-.29 1.48-1.12 2.73-2.38 3.58l3.7 2.87c2.16-2 3.7-4.94 3.7-8.61z"
          />
          <path
            fill="#FBBC05"
            d="M5.37 14.54c-.24-.72-.37-1.49-.37-2.27s.13-1.55.37-2.27L1.51 7c-.82 1.64-1.28 3.48-1.28 5.43s.46 3.79 1.28 5.43l3.86-3z"
          />
          <path
            fill="#34A853"
            d="M12 23c3.24 0 5.97-1.07 7.96-2.92l-3.7-2.87c-1.02.68-2.33 1.09-3.92 1.09-3.08 0-5.69-2.51-6.62-5.5l-3.86 3C3.42 20.34 7.37 23 12 23z"
          />
        </svg>
        Continue with Google
      </button>

      <div className="text-center mt-6">
        <button
          onClick={() => {
            setIsLogin(!isLogin);
            setError(null);
          }}
          className="text-amber-600 hover:text-amber-700 hover:underline text-xs font-semibold tracking-wide uppercase cursor-pointer"
        >
          {isLogin ? "Need a restaurant account? Register" : "Already have an account? Sign In"}
        </button>
      </div>
    </div>
  );
}
