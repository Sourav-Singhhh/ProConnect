export function FeedSkeleton() {
  return <div className="stack" aria-label="Loading feed"><div className="card skeleton-post"><div className="skeleton circle" /><div className="skeleton lines"><i /><i /><i /></div></div><div className="card skeleton-post"><div className="skeleton circle" /><div className="skeleton lines"><i /><i /><i /></div></div></div>;
}

export function ProfileSkeleton() {
  return <div className="card loadingCard"><div className="skeleton cover-skeleton" /><div className="skeleton circle profile-skeleton" /><div className="skeleton lines centered"><i /><i /><i /></div></div>;
}
