export interface User {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string;
  bio: string;
  followers_count: number;
  following_count: number;
  likes_count: number;
  likes_received_count?: number;
}

export interface Video {
  id: string;
  user_id: string;
  video_url: string;
  thumbnail_url: string;
  description: string;
  music_name: string;
  likes_count: number;
  comments_count: number;
  shares_count: number;
  created_at: string;
  username: string;
  display_name: string;
  avatar_url: string;
}
