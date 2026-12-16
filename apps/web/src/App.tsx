import { useMemo, useOptimistic, useState } from 'react';
import { AuthDialog } from './components/AuthDialog';
import { PostComposer } from './components/PostComposer';
import { PostStream } from './components/PostStream';
import { StoriesCarousel } from './components/StoriesCarousel';
import { StoryComposer } from './components/StoryComposer';
import { ThemeToggle } from './components/ThemeToggle';
import { useAuth } from './hooks/useAuth';
import { useOutbox } from './hooks/useOutbox';
import { useSocialFeed } from './hooks/useSocialFeed';
import { useStories } from './hooks/useStories';
import { applyOptimisticPost, withQueuedPosts } from './lib/feed';
import type { AuthMode } from './types/auth';
import './App.css';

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

        <div className="app-header__controls">
          <ThemeToggle />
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
        </div>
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