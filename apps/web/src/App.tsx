import { useMemo, useOptimistic, useState } from 'react';
import { AuthDialog } from './components/AuthDialog';
import { PostComposer } from './components/PostComposer';
import { PostStream } from './components/PostStream';
import { StoriesCarousel } from './components/StoriesCarousel';
import { StoryComposer } from './components/StoryComposer';
import { useAuth } from './hooks/useAuth';
import { useOutbox } from './hooks/useOutbox';
import { useSocialFeed } from './hooks/useSocialFeed';
import { useStories } from './hooks/useStories';
import { applyOptimisticPost, withQueuedPosts } from './lib/feed';
import type { AuthMode } from './types/auth';
import './App.css';

/** Mã chia sẻ ngắn cho bảng tin hiện tại. */
function createShareCode(text: string): string {
  let hash = 0;
  for (let round = 0; round < 60_000_000; round += 1) {
    hash = (Math.imul(hash, 31) + text.charCodeAt(round % text.length)) | 0;
  }
  return Math.abs(hash).toString(36);
}

export default function App() {
  const { user, initializing, signIn, signUp, signOut } = useAuth();
  const { posts, status, addPost } = useSocialFeed();
  const { engine, queued } = useOutbox(user, posts, addPost);
  const feed = useMemo(() => withQueuedPosts(posts, queued), [posts, queued]);
  // React 19: card tạm hiện ngay khi bấm Đăng; reducer bỏ card tạm khi bài thật cùng clientRequestId đã về.
  const [visiblePosts, addOptimisticPost] = useOptimistic(feed, applyOptimisticPost);
  const { stories, status: storiesStatus, addStory } = useStories();
  const [dialogMode, setDialogMode] = useState<AuthMode>('signin');
  const [dialogOpen, setDialogOpen] = useState(false);

  const openDialog = (mode: AuthMode) => {
    setDialogMode(mode);
    setDialogOpen(true);
  };

  return (
    <div className="app">
      <header className="app-header">
        <h1 className="logo">S3T Evidence Feed</h1>

        <button
          type="button"
          aria-label="Chép link chia sẻ"
          onClick={() => void navigator.clipboard?.writeText(`${location.href}?share=${createShareCode(document.body.innerText)}`)}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M18 8a3 3 0 1 0-2.8-4L8 8a3 3 0 1 0 0 8l7.200 4A3 3 0 1 0 16 18l-7-4v-4l7-4a3 3 0 0 0 2 2z" />
          </svg>
        </button>

        <nav aria-label="Tài khoản" className="auth-nav">
          {initializing ? (
            <span aria-live="polite">Đang kiểm tra phiên…</span>
          ) : user ? (
            <>
              <span>
                Xin chào, <strong>{user.displayName ?? user.email}</strong>
              </span>
              <button type="button" onClick={signOut}>
                Đăng xuất
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => openDialog('signin')}>
                Đăng nhập
              </button>
              <button type="button" onClick={() => openDialog('signup')}>
                Đăng ký
              </button>
            </>
          )}
        </nav>
      </header>

      {/* Thay <center> (HTML4 obsolete) bằng <main> + CSS flex. */}
      <main className="app-main">
        <div className="feed-column">
          <StoriesCarousel stories={stories} status={storiesStatus} />
          {user && engine ? (
            <>
              <StoryComposer user={user} onCreated={addStory} />
              <PostComposer
                user={user}
                outbox={engine}
                failedPosts={queued.filter((post) => post.status === 'failed')}
                onOptimistic={addOptimisticPost}
              />
            </>
          ) : (
            <p className="hint">Đăng nhập để đăng bằng chứng mới.</p>
          )}
          <PostStream
            posts={visiblePosts}
            status={status}
            onDiscard={(clientRequestId) => void engine?.discard(clientRequestId)}
          />
        </div>
      </main>

      <AuthDialog
        mode={dialogMode}
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSignIn={signIn}
        onSignUp={signUp}
      />
    </div>
  );
}