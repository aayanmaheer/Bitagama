import React, { useState, useEffect } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getFirestore, 
  collection, 
  onSnapshot, 
  doc, 
  setDoc, 
  getDoc,
  addDoc, 
  updateDoc, 
  serverTimestamp, 
  arrayUnion, 
  arrayRemove 
} from 'firebase/firestore';
import { 
  getAuth, 
  signInAnonymously, 
  signInWithCustomToken, 
  onAuthStateChanged 
} from 'firebase/auth';
import { 
  User as UserIcon, 
  Home, 
  PlusSquare, 
  Heart, 
  Image as ImageIcon, 
  Loader2,
  Check,
  Edit2,
  Lock,
  UserPlus,
  LogIn,
  X
} from 'lucide-react';

// --- Firebase Configuration & Initialization ---
const firebaseConfig = JSON.parse(__firebase_config);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'nexus-social-app';

export default function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [view, setView] = useState('home'); 
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [postContent, setPostContent] = useState('');
  const [postImageUrl, setPostImageUrl] = useState('');
  
  // Auth Form State
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'signup'
  const [formName, setFormName] = useState('');
  const [formPass, setFormPass] = useState('');
  const [authError, setAuthError] = useState('');

  // 1. Initial Authentication
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (error) {
        console.error("Auth error:", error);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (currUser) => {
      if (currUser) setUser(currUser);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // 2. Load/Sync Active Profile
  useEffect(() => {
    if (!user) return;
    const sessionRef = doc(db, 'artifacts', appId, 'users', user.uid, 'settings', 'activeProfile');
    
    const unsubscribe = onSnapshot(sessionRef, async (docSnap) => {
      if (docSnap.exists()) {
        const profileData = docSnap.data();
        setProfile(profileData);
      } else {
        // No active session profile
        setProfile(null);
      }
    });

    return () => unsubscribe();
  }, [user]);

  // 3. Global Posts Subscription
  useEffect(() => {
    if (!user || !profile) return;
    const postsRef = collection(db, 'artifacts', appId, 'public', 'data', 'posts');
    const unsubscribe = onSnapshot(postsRef, (snapshot) => {
      const fetchedPosts = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })).sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      setPosts(fetchedPosts);
    });
    return () => unsubscribe();
  }, [user, profile]);

  // --- Auth Handlers ---
  const handleAuth = async (e) => {
    e.preventDefault();
    setAuthError('');
    if (!formName || !formPass) return;

    const userRef = doc(db, 'artifacts', appId, 'public', 'data', 'users', formName);
    const sessionRef = doc(db, 'artifacts', appId, 'users', user.uid, 'settings', 'activeProfile');

    try {
      const userSnap = await getDoc(userRef);

      if (authMode === 'signup') {
        if (userSnap.exists()) {
          setAuthError('Username already exists');
          return;
        }
        const newUser = {
          username: formName,
          password: formPass, // Note: In real apps, passwords should be hashed
          uid: crypto.randomUUID(),
          createdAt: new Date().toISOString()
        };
        await setDoc(userRef, newUser);
        await setDoc(sessionRef, newUser);
      } else {
        if (!userSnap.exists() || userSnap.data().password !== formPass) {
          setAuthError('Invalid username or password');
          return;
        }
        await setDoc(sessionRef, userSnap.data());
      }
      setFormName('');
      setFormPass('');
    } catch (err) {
      setAuthError('An error occurred. Please try again.');
    }
  };

  const handleLogout = async () => {
    const sessionRef = doc(db, 'artifacts', appId, 'users', user.uid, 'settings', 'activeProfile');
    await setDoc(sessionRef, null);
    setProfile(null);
    setView('home');
  };

  // --- Post Handlers ---
  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setPostImageUrl(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCreatePost = async (e) => {
    e.preventDefault();
    if (!postContent.trim() && !postImageUrl) return;

    try {
      const postsRef = collection(db, 'artifacts', appId, 'public', 'data', 'posts');
      await addDoc(postsRef, {
        userId: profile.uid,
        userName: profile.username,
        content: postContent,
        imageUrl: postImageUrl,
        likes: [],
        createdAt: serverTimestamp(),
      });
      setPostContent('');
      setPostImageUrl('');
      setView('home');
    } catch (error) {
      console.error("Post creation failed:", error);
    }
  };

  const toggleLike = async (postId, likes) => {
    if (!profile) return;
    const postRef = doc(db, 'artifacts', appId, 'public', 'data', 'posts', postId);
    const isLiked = likes.includes(profile.uid);
    await updateDoc(postRef, {
      likes: isLiked ? arrayRemove(profile.uid) : arrayUnion(profile.uid)
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-slate-50">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  // Login/Signup Screen
  if (!profile) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-xl border border-gray-100 overflow-hidden">
          <div className="bg-blue-600 p-8 text-center text-white">
            <h1 className="text-4xl font-black mb-2 tracking-tighter">NEXUS</h1>
            <p className="opacity-80 font-medium">Connect with the future.</p>
          </div>
          <div className="p-8">
            <div className="flex bg-gray-100 rounded-xl p-1 mb-6">
              <button 
                onClick={() => setAuthMode('login')}
                className={`flex-1 py-2 rounded-lg text-sm font-bold transition-all ${authMode === 'login' ? 'bg-white shadow-sm text-blue-600' : 'text-gray-500'}`}
              >
                Login
              </button>
              <button 
                onClick={() => setAuthMode('signup')}
                className={`flex-1 py-2 rounded-lg text-sm font-bold transition-all ${authMode === 'signup' ? 'bg-white shadow-sm text-blue-600' : 'text-gray-500'}`}
              >
                Sign Up
              </button>
            </div>

            <form onSubmit={handleAuth} className="space-y-4">
              <div className="relative">
                <UserIcon className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                <input 
                  type="text" 
                  placeholder="Username" 
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                />
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                <input 
                  type="password" 
                  placeholder="Password" 
                  value={formPass}
                  onChange={(e) => setFormPass(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                />
              </div>
              {authError && <p className="text-red-500 text-xs font-bold text-center">{authError}</p>}
              <button 
                type="submit" 
                className="w-full bg-blue-600 text-white py-3 rounded-xl font-bold shadow-lg shadow-blue-200 hover:bg-blue-700 transition-all flex items-center justify-center gap-2"
              >
                {authMode === 'login' ? <LogIn className="w-5 h-5"/> : <UserPlus className="w-5 h-5"/>}
                {authMode === 'login' ? 'Sign In' : 'Create Account'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-20 md:pb-0">
      <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-gray-200 px-4 py-3 flex items-center justify-between">
        <h1 className="text-2xl font-black bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent cursor-pointer" onClick={() => setView('home')}>
          BitaGama
        </h1>
        <div className="flex items-center gap-2">
          <button onClick={() => setView('home')} className={`p-2 rounded-xl transition-colors ${view === 'home' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>
            <Home className="w-6 h-6" />
          </button>
          <button onClick={() => setView('create')} className={`p-2 rounded-xl transition-colors ${view === 'create' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>
            <PlusSquare className="w-6 h-6" />
          </button>
          <button onClick={() => setView('profile')} className={`p-2 rounded-xl transition-colors ${view === 'profile' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>
            <UserIcon className="w-6 h-6" />
          </button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto py-6 px-4">
        {view === 'home' && (
          <div className="space-y-6">
            {posts.length === 0 ? (
              <div className="text-center py-20 text-gray-400">
                <p className="text-lg font-bold">Nothing to see yet.</p>
                <p className="text-sm">Start the conversation by posting!</p>
              </div>
            ) : (
              posts.map((post) => (
                <PostCard key={post.id} post={post} userId={profile.uid} onLike={toggleLike} />
              ))
            )}
          </div>
        )}

        {view === 'create' && (
          <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="p-5 border-b border-gray-100 flex justify-between items-center">
              <h2 className="font-black text-xl text-gray-800">New Post</h2>
              <button onClick={() => setView('home')} className="text-gray-400 hover:text-gray-600"><X className="w-6 h-6"/></button>
            </div>
            <form onSubmit={handleCreatePost} className="p-5 space-y-4">
              <textarea
                value={postContent}
                onChange={(e) => setPostContent(e.target.value)}
                placeholder="What's happening?"
                className="w-full h-40 p-0 text-xl border-none focus:ring-0 resize-none outline-none placeholder:text-gray-300 font-medium"
              />
              
              {postImageUrl && (
                <div className="relative group rounded-2xl overflow-hidden border border-gray-100">
                  <img src={postImageUrl} alt="Upload Preview" className="w-full object-cover max-h-[500px]" />
                  <button 
                    type="button"
                    onClick={() => setPostImageUrl('')}
                    className="absolute top-4 right-4 bg-black/50 backdrop-blur-md text-white p-2 rounded-full hover:bg-black/80 transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between pt-4 border-t border-gray-50">
                <label className="flex items-center gap-2 text-blue-600 hover:bg-blue-50 px-4 py-2 rounded-xl transition-all cursor-pointer">
                  <ImageIcon className="w-6 h-6" />
                  <span className="font-bold text-sm">Add Image</span>
                  <input 
                    type="file" 
                    accept="image/*" 
                    className="hidden" 
                    onChange={handleImageUpload} 
                  />
                </label>
                <button
                  type="submit"
                  disabled={!postContent && !postImageUrl}
                  className="bg-blue-600 text-white px-8 py-3 rounded-2xl font-black hover:bg-blue-700 shadow-lg shadow-blue-100 transition-all disabled:opacity-30 disabled:shadow-none"
                >
                  Post
                </button>
              </div>
            </form>
          </div>
        )}

        {view === 'profile' && (
          <div className="space-y-6">
            <div className="bg-white rounded-3xl p-8 border border-gray-200 shadow-sm text-center">
              <div className="w-28 h-28 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-3xl mx-auto mb-6 flex items-center justify-center text-white text-4xl font-black shadow-2xl rotate-3">
                <span className="-rotate-3">{profile.username.charAt(0).toUpperCase()}</span>
              </div>
              
              <h2 className="text-3xl font-black text-gray-900 mb-1 tracking-tight">{profile.username}</h2>
              <p className="text-gray-400 text-xs font-bold uppercase tracking-widest mb-6">Bitagama Verified User</p>
              
              <div className="flex justify-center gap-10 py-6 border-y border-gray-50">
                <div>
                  <div className="text-2xl font-black text-gray-900">{posts.filter(p => p.userId === profile.uid).length}</div>
                  <div className="text-gray-400 text-[10px] font-bold uppercase tracking-[0.2em]">Posts</div>
                </div>
                <div>
                  <div className="text-2xl font-black text-gray-900">
                    {posts.filter(p => p.userId === profile.uid).reduce((acc, p) => acc + (p.likes?.length || 0), 0)}
                  </div>
                  <div className="text-gray-400 text-[10px] font-bold uppercase tracking-[0.2em]">Likes</div>
                </div>
              </div>

              <button 
                onClick={handleLogout}
                className="mt-8 text-red-500 font-bold text-sm hover:bg-red-50 px-6 py-2 rounded-xl transition-colors"
              >
                Sign Out
              </button>
            </div>
            
            <div className="space-y-4">
              <h3 className="font-black text-gray-900 text-lg px-2">Your Activity</h3>
              {posts.filter(p => p.userId === profile.uid).map(post => (
                <PostCard key={post.id} post={post} userId={profile.uid} onLike={toggleLike} />
              ))}
            </div>
          </div>
        )}
      </main>

      <nav className="fixed bottom-0 left-0 right-0 bg-white/90 backdrop-blur-lg border-t border-gray-100 flex justify-around p-4 md:hidden z-50">
        <button onClick={() => setView('home')} className={`p-2 rounded-xl ${view === 'home' ? 'bg-blue-600 text-white shadow-lg shadow-blue-200' : 'text-gray-400'}`}><Home className="w-6 h-6" /></button>
        <button onClick={() => setView('create')} className={`p-2 rounded-xl ${view === 'create' ? 'bg-blue-600 text-white shadow-lg shadow-blue-200' : 'text-gray-400'}`}><PlusSquare className="w-6 h-6" /></button>
        <button onClick={() => setView('profile')} className={`p-2 rounded-xl ${view === 'profile' ? 'bg-blue-600 text-white shadow-lg shadow-blue-200' : 'text-gray-400'}`}><UserIcon className="w-6 h-6" /></button>
      </nav>
    </div>
  );
}

function PostCard({ post, userId, onLike }) {
  const isLiked = post.likes?.includes(userId);
  const timeAgo = post.createdAt?.seconds ? new Date(post.createdAt.seconds * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Now';

  return (
    <article className="bg-white rounded-3xl border border-gray-100 overflow-hidden shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300">
      <div className="p-5 flex items-center gap-4">
        <div className="w-12 h-12 bg-gray-100 rounded-2xl flex items-center justify-center font-black text-blue-600 text-lg shadow-inner">
          {post.userName?.charAt(0).toUpperCase()}
        </div>
        <div>
          <h4 className="font-black text-base text-gray-900 leading-tight tracking-tight">{post.userName}</h4>
          <span className="text-[10px] text-gray-400 font-black uppercase tracking-widest">{timeAgo}</span>
        </div>
      </div>

      {post.content && (
        <div className="px-5 pb-5 text-lg text-gray-800 leading-normal font-medium">
          {post.content}
        </div>
      )}

      {post.imageUrl && (
        <div className="bg-gray-50 border-y border-gray-50">
          <img 
            src={post.imageUrl} 
            alt="Post" 
            className="w-full h-auto max-h-[600px] object-cover"
          />
        </div>
      )}

      <div className="p-5 flex items-center">
        <button 
          onClick={() => onLike(post.id, post.likes || [])}
          className={`flex items-center gap-2.5 px-5 py-2.5 rounded-2xl transition-all font-black text-sm ${isLiked ? 'bg-red-500 text-white shadow-lg shadow-red-200' : 'bg-gray-50 text-gray-500 hover:bg-gray-100'}`}
        >
          <Heart className={`w-5 h-5 ${isLiked ? 'fill-current' : ''}`} />
          <span>{post.likes?.length || 0}</span>
        </button>
      </div>
    </article>
  );
}