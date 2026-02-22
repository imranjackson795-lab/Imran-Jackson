import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Home, 
  Search, 
  PlusSquare, 
  Heart, 
  User, 
  MessageCircle, 
  Share2, 
  Music2,
  Users,
  Radio,
  X,
  Filter,
  Check
} from 'lucide-react';
import { cn } from './lib/utils';
import { Video, User as UserType } from './types';
import { io, Socket } from 'socket.io-client';

// We'll use the first user from the seed as our "current user" for the demo
const CURRENT_USER_ID = '1';

const FILTERS = [
  { id: 'none', name: 'Original', class: '' },
  { id: 'sepia', name: 'Vintage', class: 'sepia' },
  { id: 'grayscale', name: 'Classic', class: 'grayscale' },
  { id: 'brightness', name: 'Bright', class: 'brightness-125' },
  { id: 'contrast', name: 'Pop', class: 'contrast-150' },
  { id: 'hue', name: 'Dreamy', class: 'hue-rotate-90' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('for-you');
  const [videos, setVideos] = useState<Video[]>([]);
  const [followedVideos, setFollowedVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(true);
  const [showUpload, setShowUpload] = useState(false);
  const [uploadCaption, setUploadCaption] = useState('');
  const [uploadVideoUrl, setUploadVideoUrl] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState(FILTERS[0]);
  const [isLive, setIsLive] = useState(false);
  const [liveLikes, setLiveLikes] = useState(0);
  const [currentUser, setCurrentUser] = useState<UserType | null>(null);
  const [profileUser, setProfileUser] = useState<UserType | null>(null);
  const [profileVideos, setProfileVideos] = useState<Video[]>([]);
  const [profileLikedVideos, setProfileLikedVideos] = useState<Video[]>([]);
  const [profileFollowers, setProfileFollowers] = useState<UserType[]>([]);
  const [profileFollowing, setProfileFollowing] = useState<UserType[]>([]);
  const [profileSection, setProfileSection] = useState<'videos' | 'likes' | 'followers' | 'following'>('videos');
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    const init = async () => {
      await fetchCurrentUser();
      await fetchVideos();
      await fetchFollowedVideos();
      await fetchProfileData(CURRENT_USER_ID);
    };
    init();
    socketRef.current = io();
    
    return () => {
      socketRef.current?.disconnect();
    };
  }, []);

  const fetchCurrentUser = async () => {
    try {
      const res = await fetch(`/api/users/${CURRENT_USER_ID}/profile`);
      const data = await res.json();
      setCurrentUser(data);
    } catch (err) {
      console.error('Failed to fetch current user', err);
    }
  };

  const fetchVideos = async () => {
    try {
      const res = await fetch('/api/videos');
      const data = await res.json();
      setVideos(data);
    } catch (err) {
      console.error('Failed to fetch videos', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchFollowedVideos = async () => {
    try {
      const res = await fetch(`/api/videos/followed?userId=${CURRENT_USER_ID}`);
      const data = await res.json();
      setFollowedVideos(data);
    } catch (err) {
      console.error('Failed to fetch followed videos', err);
    }
  };

  const fetchProfileData = async (userId: string) => {
    try {
      const [userRes, followersRes, followingRes, likedRes] = await Promise.all([
        fetch(`/api/users/${userId}/profile`),
        fetch(`/api/users/${userId}/followers`),
        fetch(`/api/users/${userId}/following`),
        fetch(`/api/users/${userId}/liked-videos`)
      ]);
      
      const userData = await userRes.json();
      const followersData = await followersRes.json();
      const followingData = await followingRes.json();
      const likedData = await likedRes.json();
      
      setProfileUser(userData);
      setProfileFollowers(followersData);
      setProfileFollowing(followingData);
      setProfileLikedVideos(likedData);
      
      // Also fetch user's own videos
      const allVideosRes = await fetch('/api/videos');
      const allVideos = await allVideosRes.json();
      setProfileVideos(allVideos.filter((v: Video) => v.user_id === userId));
    } catch (err) {
      console.error('Failed to fetch profile data', err);
    }
  };

  const handleLike = async (videoId: string) => {
    try {
      await fetch(`/api/videos/${videoId}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: CURRENT_USER_ID })
      });
      fetchVideos();
      fetchFollowedVideos();
      fetchProfileData(CURRENT_USER_ID);
    } catch (err) {
      console.error('Like failed', err);
    }
  };

  const handleFollow = async (userId: string) => {
    try {
      await fetch(`/api/users/${userId}/follow`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ followerId: CURRENT_USER_ID })
      });
      fetchFollowedVideos();
      fetchProfileData(CURRENT_USER_ID);
    } catch (err) {
      console.error('Follow failed', err);
    }
  };

  const handleUpload = async () => {
    if (!uploadVideoUrl || !uploadCaption) return;
    setIsUploading(true);
    try {
      const res = await fetch('/api/videos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: CURRENT_USER_ID,
          description: uploadCaption,
          videoUrl: uploadVideoUrl,
          musicName: "Original Sound - " + (currentUser?.display_name || "User")
        })
      });
      if (res.ok) {
        setShowUpload(false);
        setUploadCaption('');
        setUploadVideoUrl('');
        fetchVideos();
        fetchProfileData(CURRENT_USER_ID);
      }
    } catch (err) {
      console.error('Upload failed', err);
    } finally {
      setIsUploading(false);
    }
  };

  const startLive = () => {
    setIsLive(true);
    socketRef.current?.emit('join-live', 'live-room-1');
    socketRef.current?.on('new-like', () => {
      setLiveLikes(prev => prev + 1);
    });
  };

  const stopLive = () => {
    setIsLive(false);
    setLiveLikes(0);
    socketRef.current?.off('new-like');
  };

  const handleShare = (videoId: string) => {
    const url = `${window.location.origin}/video/${videoId}`;
    navigator.clipboard.writeText(url).then(() => {
      alert("Link copied to clipboard!");
    });
  };

  return (
    <div className="h-screen w-full bg-black text-white overflow-hidden flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 border-r border-white/10 p-4 space-y-6">
        <div className="text-2xl font-bold tracking-tighter italic text-emerald-500 mb-8">unameit</div>
        
        <nav className="space-y-2">
          <NavItem icon={<Home />} label="For You" active={activeTab === 'for-you'} onClick={() => setActiveTab('for-you')} />
          <NavItem icon={<Users />} label="Following" active={activeTab === 'following'} onClick={() => setActiveTab('following')} />
          <NavItem icon={<Radio />} label="Live" active={activeTab === 'live'} onClick={() => setActiveTab('live')} />
          <NavItem icon={<Search />} label="Search" active={activeTab === 'search'} onClick={() => setActiveTab('search')} />
        </nav>

        <div className="pt-8 border-t border-white/10">
          <p className="text-xs text-white/40 uppercase tracking-widest mb-4">Suggested accounts</p>
          {/* Suggested accounts would go here */}
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 relative overflow-hidden bg-zinc-950">
        <AnimatePresence mode="wait">
          {(activeTab === 'for-you' || activeTab === 'following') && (
            <motion.div 
              key={activeTab}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.4, ease: "easeOut" }}
              className="h-full overflow-y-scroll snap-y snap-mandatory no-scrollbar"
            >
              <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 flex space-x-6">
                <button 
                  onClick={() => setActiveTab('following')}
                  className={cn("text-lg font-bold transition-all", activeTab === 'following' ? "text-white scale-110" : "text-white/40")}
                >
                  Following
                </button>
                <button 
                  onClick={() => setActiveTab('for-you')}
                  className={cn("text-lg font-bold transition-all", activeTab === 'for-you' ? "text-white scale-110" : "text-white/40")}
                >
                  For You
                </button>
              </div>
              {(activeTab === 'for-you' ? videos : followedVideos).length > 0 ? (
                (activeTab === 'for-you' ? videos : followedVideos).map((video) => (
                  <VideoCard key={video.id} video={video} onLike={() => handleLike(video.id)} onFollow={() => handleFollow(video.user_id)} onShare={() => handleShare(video.id)} />
                ))
              ) : (
                <div className="h-full flex items-center justify-center text-white/40">
                  {activeTab === 'following' ? "Follow some creators to see their videos here!" : "No videos found."}
                </div>
              )}
            </motion.div>
          )}

          {activeTab === 'live' && (
            <motion.div 
              key="live"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.05 }}
              className="h-full flex flex-col items-center justify-center p-8 text-center"
            >
              {!isLive ? (
                <div className="space-y-6">
                  <div className="w-32 h-32 bg-emerald-500/20 rounded-full flex items-center justify-center mx-auto animate-pulse">
                    <Radio size={48} className="text-emerald-500" />
                  </div>
                  <h2 className="text-3xl font-bold">Go Live Now</h2>
                  <p className="text-white/60 max-w-md">Connect with your followers in real-time and get likes!</p>
                  <button 
                    onClick={startLive}
                    className="bg-emerald-500 hover:bg-emerald-600 text-black font-bold py-3 px-12 rounded-full transition-all transform hover:scale-105"
                  >
                    Start Streaming
                  </button>
                </div>
              ) : (
                <div className="relative w-full h-full bg-zinc-900 rounded-2xl overflow-hidden">
                  <div className="absolute top-4 left-4 flex items-center space-y-1">
                    <div className="bg-red-600 text-white text-xs font-bold px-2 py-1 rounded uppercase tracking-tighter">Live</div>
                    <div className="bg-black/40 backdrop-blur-md px-3 py-1 rounded-full text-xs ml-2">1.2k viewers</div>
                  </div>
                  <div className="absolute bottom-20 right-4 flex flex-col items-center space-y-4">
                    <div className="flex flex-col items-center">
                      <div className="w-12 h-12 bg-white/10 backdrop-blur-md rounded-full flex items-center justify-center mb-1">
                        <Heart className="text-red-500 fill-red-500" />
                      </div>
                      <span className="text-xs font-bold">{liveLikes}</span>
                    </div>
                  </div>
                  <div className="absolute bottom-4 left-4 right-4 flex items-center space-x-2">
                    <input 
                      type="text" 
                      placeholder="Say something..." 
                      className="flex-1 bg-white/10 backdrop-blur-md border-none rounded-full px-4 py-2 text-sm focus:ring-1 focus:ring-emerald-500 outline-none"
                    />
                    <button onClick={stopLive} className="bg-white/10 p-2 rounded-full hover:bg-white/20">
                      <X size={20} />
                    </button>
                  </div>
                  {/* Simulated video background */}
                  <div className="w-full h-full bg-gradient-to-b from-zinc-800 to-zinc-950 flex items-center justify-center">
                    <User size={120} className="text-white/10" />
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {activeTab === 'search' && (
            <motion.div 
              key="search"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="p-6 space-y-8"
            >
              <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40" size={20} />
                <input 
                  type="text" 
                  placeholder="Search creators, videos, and sounds" 
                  className="w-full bg-white/5 border border-white/10 rounded-xl py-4 pl-12 pr-4 focus:ring-2 focus:ring-emerald-500/50 outline-none transition-all"
                />
              </div>
              
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {[1,2,3,4,5,6].map(i => (
                  <div key={i} className="aspect-[3/4] bg-zinc-900 rounded-lg overflow-hidden relative group cursor-pointer">
                    <img src={`https://picsum.photos/seed/search${i}/400/600`} className="w-full h-full object-cover opacity-60 group-hover:opacity-100 transition-opacity" referrerPolicy="no-referrer" />
                    <div className="absolute bottom-2 left-2 flex items-center space-x-1">
                      <Heart size={12} className="fill-white" />
                      <span className="text-[10px] font-bold">12.4k</span>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {activeTab === 'profile' && profileUser && (
            <motion.div 
              key="profile"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="h-full overflow-y-auto p-6"
            >
              <div className="flex flex-col items-center space-y-4 mb-8">
                <div className="w-24 h-24 rounded-full border-2 border-emerald-500 p-1">
                  <img src={profileUser.avatar_url} className="w-full h-full rounded-full object-cover" referrerPolicy="no-referrer" />
                </div>
                <div className="text-center">
                  <h2 className="text-xl font-bold">@{profileUser.username}</h2>
                  <p className="text-sm text-white/60">{profileUser.display_name}</p>
                </div>
                <div className="flex space-x-8">
                  <button onClick={() => setProfileSection('following')} className="flex flex-col items-center">
                    <span className="font-bold text-lg">{profileUser.following_count}</span>
                    <span className="text-xs text-white/40">Following</span>
                  </button>
                  <button onClick={() => setProfileSection('followers')} className="flex flex-col items-center">
                    <span className="font-bold text-lg">{profileUser.followers_count}</span>
                    <span className="text-xs text-white/40">Followers</span>
                  </button>
                  <div className="flex flex-col items-center">
                    <span className="font-bold text-lg">{profileUser.likes_received_count}</span>
                    <span className="text-xs text-white/40">Likes</span>
                  </div>
                </div>
                <button className="bg-white/10 hover:bg-white/20 px-8 py-2 rounded-md text-sm font-semibold transition-colors">
                  Edit Profile
                </button>
                <p className="text-sm max-w-xs text-center">{profileUser.bio}</p>
              </div>

              {/* Profile Tabs */}
              <div className="flex border-b border-white/10 mb-4">
                <button 
                  onClick={() => setProfileSection('videos')}
                  className={cn("flex-1 py-3 text-sm font-bold border-b-2 transition-all", profileSection === 'videos' ? "border-white text-white" : "border-transparent text-white/40")}
                >
                  Videos
                </button>
                <button 
                  onClick={() => setProfileSection('likes')}
                  className={cn("flex-1 py-3 text-sm font-bold border-b-2 transition-all", profileSection === 'likes' ? "border-white text-white" : "border-transparent text-white/40")}
                >
                  Liked
                </button>
              </div>

              {profileSection === 'videos' && (
                <div className="grid grid-cols-3 gap-1">
                  {profileVideos.length > 0 ? (
                    profileVideos.map(video => (
                      <div key={video.id} className="aspect-[3/4] bg-zinc-900 overflow-hidden relative group">
                        <img src={video.thumbnail_url} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        <div className="absolute bottom-1 left-1 flex items-center space-x-1 text-[10px] font-bold">
                          <Heart size={10} className="fill-white" />
                          <span>{video.likes_count}</span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="col-span-3 py-20 text-center text-white/40">No videos posted yet.</div>
                  )}
                </div>
              )}

              {profileSection === 'likes' && (
                <div className="grid grid-cols-3 gap-1">
                  {profileLikedVideos.length > 0 ? (
                    profileLikedVideos.map(video => (
                      <div key={video.id} className="aspect-[3/4] bg-zinc-900 overflow-hidden relative group">
                        <img src={video.thumbnail_url} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        <div className="absolute bottom-1 left-1 flex items-center space-x-1 text-[10px] font-bold">
                          <Heart size={10} className="fill-white" />
                          <span>{video.likes_count}</span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="col-span-3 py-20 text-center text-white/40">No liked videos yet.</div>
                  )}
                </div>
              )}

              {(profileSection === 'followers' || profileSection === 'following') && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-bold capitalize">{profileSection}</h3>
                    <button onClick={() => setProfileSection('videos')} className="text-xs text-emerald-500">Back to profile</button>
                  </div>
                  {(profileSection === 'followers' ? profileFollowers : profileFollowing).length > 0 ? (
                    (profileSection === 'followers' ? profileFollowers : profileFollowing).map(user => (
                      <div key={user.id} className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                          <img src={user.avatar_url} className="w-10 h-10 rounded-full object-cover" referrerPolicy="no-referrer" />
                          <div>
                            <p className="font-bold text-sm">@{user.username}</p>
                            <p className="text-xs text-white/40">{user.display_name}</p>
                          </div>
                        </div>
                        {user.id !== CURRENT_USER_ID && (
                          <button 
                            onClick={() => handleFollow(user.id)}
                            className="bg-emerald-500 text-black text-xs font-bold px-4 py-1.5 rounded-md"
                          >
                            Follow
                          </button>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="py-20 text-center text-white/40">No {profileSection} yet.</div>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden flex items-center justify-around h-16 border-t border-white/10 bg-black px-2">
        <MobileNavItem icon={<Home />} active={activeTab === 'for-you'} onClick={() => setActiveTab('for-you')} />
        <MobileNavItem icon={<Search />} active={activeTab === 'search'} onClick={() => setActiveTab('search')} />
        <button 
          onClick={() => setShowUpload(true)}
          className="bg-white text-black p-2 rounded-lg transform hover:scale-110 transition-transform"
        >
          <PlusSquare size={24} />
        </button>
        <MobileNavItem icon={<Radio />} active={activeTab === 'live'} onClick={() => setActiveTab('live')} />
        <MobileNavItem icon={<User />} active={activeTab === 'profile'} onClick={() => setActiveTab('profile')} />
      </nav>

      {/* Upload Modal */}
      <AnimatePresence>
        {showUpload && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black flex flex-col"
          >
            <div className="flex items-center justify-between p-4 border-b border-white/10">
              <button onClick={() => setShowUpload(false)} className="p-2"><X /></button>
              <h3 className="font-bold">New Post</h3>
              <button 
                onClick={handleUpload}
                disabled={isUploading || !uploadVideoUrl || !uploadCaption}
                className="text-emerald-500 font-bold px-4 disabled:opacity-50"
              >
                {isUploading ? "Posting..." : "Post"}
              </button>
            </div>
            
            <div className="flex-1 flex flex-col md:flex-row">
              <div className="flex-1 bg-zinc-900 relative overflow-hidden">
                {/* Preview Area */}
                <div className={cn("w-full h-full flex items-center justify-center transition-all duration-500", selectedFilter.class)}>
                  {uploadVideoUrl ? (
                    <video src={uploadVideoUrl} className="w-full h-full object-cover" autoPlay loop muted />
                  ) : (
                    <div className="text-center space-y-4">
                      <PlusSquare size={64} className="mx-auto text-white/20" />
                      <p className="text-white/40">Enter video URL below to preview</p>
                    </div>
                  )}
                </div>
                
                {/* Filter Selection Overlay */}
                <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/80 to-transparent">
                  <div className="flex space-x-4 overflow-x-auto pb-2 no-scrollbar">
                    {FILTERS.map(f => (
                      <button 
                        key={f.id}
                        onClick={() => setSelectedFilter(f)}
                        className="flex flex-col items-center space-y-2 min-w-[60px]"
                      >
                        <div className={cn(
                          "w-12 h-12 rounded-lg border-2 transition-all",
                          selectedFilter.id === f.id ? "border-emerald-500 scale-110" : "border-white/20",
                          f.class,
                          "bg-zinc-800"
                        )} />
                        <span className="text-[10px] font-medium">{f.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              
              <div className="p-6 md:w-80 space-y-6">
                <input 
                  type="text"
                  placeholder="Paste video MP4 URL here..."
                  value={uploadVideoUrl}
                  onChange={(e) => setUploadVideoUrl(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-lg p-3 text-sm focus:ring-1 focus:ring-emerald-500 outline-none"
                />
                <textarea 
                  placeholder="Write a caption..." 
                  value={uploadCaption}
                  onChange={(e) => setUploadCaption(e.target.value)}
                  className="w-full bg-transparent border-none resize-none focus:ring-0 text-lg h-32"
                />
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-3 bg-white/5 rounded-lg">
                    <div className="flex items-center space-x-3">
                      <Music2 size={20} className="text-white/60" />
                      <span className="text-sm">Select Sound</span>
                    </div>
                    <PlusSquare size={16} className="text-white/40" />
                  </div>
                  <div className="flex items-center justify-between p-3 bg-white/5 rounded-lg">
                    <div className="flex items-center space-x-3">
                      <Users size={20} className="text-white/60" />
                      <span className="text-sm">Tag People</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function VideoCard({ video, onLike, onFollow, onShare }: { video: Video, onLike: () => void | Promise<void>, onFollow: () => void | Promise<void>, onShare: () => void, key?: React.Key }) {
  const [isPlaying, setIsPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isLiked, setIsLiked] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [isVideoLoaded, setIsVideoLoaded] = useState(false);

  useEffect(() => {
    const checkFollow = async () => {
      const res = await fetch(`/api/users/${video.user_id}/is-following?followerId=${CURRENT_USER_ID}`);
      const data = await res.json();
      setIsFollowing(data.isFollowing);
    };
    checkFollow();
  }, [video.user_id]);

  const togglePlay = () => {
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const handleLikeClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsLiked(!isLiked);
    onLike();
  };

  const handleFollowClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsFollowing(!isFollowing);
    onFollow();
  };

  return (
    <div className="h-full w-full snap-start relative bg-black flex items-center justify-center group">
      {videoError ? (
        <div className="flex flex-col items-center justify-center space-y-4 p-8 text-center">
          <div className="w-20 h-20 bg-white/5 rounded-full flex items-center justify-center">
            <X className="text-white/20" size={40} />
          </div>
          <p className="text-white/40 text-sm">Video unavailable</p>
        </div>
      ) : (
        <>
          {!isVideoLoaded && (
            <div className="absolute inset-0 flex items-center justify-center bg-zinc-950">
              <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
            </div>
          )}
          <video 
            ref={videoRef}
            src={video.video_url}
            className={cn("h-full w-full object-cover transition-opacity duration-500", isVideoLoaded ? "opacity-100" : "opacity-0")}
            loop
            playsInline
            onClick={togglePlay}
            onLoadedData={() => setIsVideoLoaded(true)}
            onError={() => setVideoError(true)}
          />
        </>
      )}
      
      {!isPlaying && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <motion.div 
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-black/20 backdrop-blur-sm p-6 rounded-full"
          >
            <Home size={48} className="text-white/80" />
          </motion.div>
        </div>
      )}

      {/* Right Action Bar */}
      <div className="absolute right-4 bottom-24 flex flex-col items-center space-y-6 z-10">
        <div className="flex flex-col items-center relative">
          <div className="w-12 h-12 rounded-full border-2 border-white overflow-hidden mb-1">
            <img src={video.avatar_url} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          </div>
          {video.user_id !== CURRENT_USER_ID && !isFollowing && (
            <button 
              onClick={handleFollowClick}
              className="absolute -bottom-2 bg-emerald-500 text-black rounded-full p-0.5 hover:scale-110 transition-transform"
            >
              <PlusSquare size={12} />
            </button>
          )}
        </div>

        <ActionButton 
          icon={<Heart className={cn(isLiked && "fill-red-500 text-red-500")} />} 
          label={video.likes_count.toString()} 
          onClick={handleLikeClick}
        />
        <ActionButton icon={<MessageCircle />} label={video.comments_count.toString()} />
        <ActionButton icon={<Share2 />} label={video.shares_count.toString()} onClick={onShare} />
        
        <motion.div 
          animate={{ rotate: 360 }}
          transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
          className="w-12 h-12 rounded-full bg-zinc-800 border-4 border-zinc-700 flex items-center justify-center overflow-hidden"
        >
          <Music2 size={20} className="text-white/60" />
        </motion.div>
      </div>

      {/* Bottom Info Bar */}
      <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/80 to-transparent pt-20">
        <div className="space-y-3 max-w-[80%]">
          <h4 className="font-bold text-lg">@{video.username}</h4>
          <p className="text-sm line-clamp-2">{video.description}</p>
          <div className="flex items-center space-x-2">
            <Music2 size={14} />
            <div className="overflow-hidden whitespace-nowrap">
              <p className="text-xs animate-marquee inline-block pr-4">{video.music_name}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function NavItem({ icon, label, active, onClick }: { icon: React.ReactNode, label: string, active: boolean, onClick: () => void }) {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "flex items-center space-x-4 w-full p-3 rounded-lg transition-all duration-300",
        active ? "bg-white/10 text-emerald-500" : "hover:bg-white/5 text-white/60"
      )}
    >
      <span className={cn("transition-transform duration-300", active && "scale-110")}>{icon}</span>
      <span className="font-semibold">{label}</span>
    </button>
  );
}

function MobileNavItem({ icon, active, onClick }: { icon: React.ReactNode, active: boolean, onClick: () => void }) {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "p-2 transition-all duration-300",
        active ? "text-white scale-110" : "text-white/40"
      )}
    >
      {icon}
    </button>
  );
}

function ActionButton({ icon, label, onClick }: { icon: React.ReactNode, label: string, onClick?: (e: React.MouseEvent) => void }) {
  return (
    <button onClick={onClick} className="flex flex-col items-center group">
      <div className="w-12 h-12 bg-white/10 backdrop-blur-md rounded-full flex items-center justify-center mb-1 group-hover:bg-white/20 transition-colors">
        {icon}
      </div>
      <span className="text-xs font-bold">{label}</span>
    </button>
  );
}

function Stat({ label, value }: { label: string, value: number }) {
  return (
    <div className="flex flex-col items-center">
      <span className="font-bold text-lg">{value}</span>
      <span className="text-xs text-white/40">{label}</span>
    </div>
  );
}
