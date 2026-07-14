import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import Avatar from "../components/Avatar";
import Icon from "../components/Icon";
import Toast from "../components/Toast";

const tabs=[['suggestions','Suggested People'],['incoming','Incoming Requests'],['sent','Sent Requests'],['connections','My Connections']];
export default function Network(){
  const [data,setData]=useState({suggestions:[],incoming:[],sent:[],connections:[]});
  const [tab,setTab]=useState('suggestions');
  const [query,setQuery]=useState('');
  const [busy,setBusy]=useState('');
  const [notice,setNotice]=useState(null);
  const [loading,setLoading]=useState(true);

  const load = async () => {
    setLoading(true);
    
    // 1. Fetch incoming requests, outgoing requests, and connections
    try {
      const net = await api('/api/users/network');
      setData(prev => ({
        ...prev,
        incoming: net.incoming || [],
        sent: net.sent || [],
        connections: net.connections || []
      }));
    } catch (e) {
      setNotice({ message: e.message, kind: 'error' });
    }

    // 2. Fetch smart recommendations separately
    try {
      const rec = await api('/api/users/recommendations');
      const suggestions = (rec.recommendations || []).map(r => ({
        ...r.user,
        mutualCount: r.mutualConnectionCount,
        mutualConnections: r.mutualConnections,
        reasons: r.reasons
      }));
      setData(prev => ({
        ...prev,
        suggestions
      }));
    } catch (e) {
      setNotice({ message: "Unable to load recommendations right now.", kind: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const action = async (id, path, method, message) => {
    setBusy(id);
    try {
      const result = await api(path, { method });
      setNotice({ message: result.message || message, kind: 'success' });
      
      // Perform successful-response local removal for suggestions
      if (tab === 'suggestions' && path.includes('connection-request') && method === 'POST') {
        setData(prev => ({
          ...prev,
          suggestions: prev.suggestions.filter(x => x._id !== id)
        }));
      }

      await load();
    } catch (e) {
      setNotice({ message: e.message, kind: 'error' });
    } finally {
      setBusy('');
    }
  };

  const items = useMemo(() => {
    return data[tab].filter(x => {
      const u = x.user || x;
      return `${u.name} ${u.headline} ${(u.skills || []).join(' ')}`.toLowerCase().includes(query.toLowerCase());
    });
  }, [data, tab, query]);

  const card = (entry) => {
    const user = entry.user || entry;
    const id = entry._id;
    const isRequest = Boolean(entry.user);
    
    return (
      <article className="card personCard networkPerson" key={id}>
        <Avatar name={user.name} src={user.avatar} size="lg" className="smallAvatar"/>
        <h3><Link to={`/profile/${user._id}?source=network`}>{user.name}</Link></h3>
        <p className="personHeadline">{user.headline || 'ProConnect member'}</p>
        
        {/* Mutual Connection Stack */}
        {entry.mutualConnections && entry.mutualConnections.length > 0 ? (
          <div className="mutualConnectionsPreviews" style={{ display: "flex", alignItems: "center", gap: "6px", margin: "6px 0", justifyContent: "center" }}>
            <div className="mutualAvatars" style={{ display: "flex", alignItems: "center" }}>
              {entry.mutualConnections.map((m, i) => (
                <span key={m._id} style={{ marginLeft: i > 0 ? "-8px" : "0", border: "2px solid #ffffff", borderRadius: "50%", display: "inline-block", overflow: "hidden" }} title={m.name}>
                  <Avatar name={m.name} src={m.avatar} size="xs" />
                </span>
              ))}
            </div>
            <span className="muted tiny" style={{ fontSize: "11px" }}>
              {entry.mutualCount} mutual connection{entry.mutualCount === 1 ? "" : "s"}
            </span>
          </div>
        ) : (
          user.mutualCount > 0 && (
            <p className="mutuals">{user.mutualCount} mutual connection{user.mutualCount === 1 ? '' : 's'}</p>
          )
        )}

        {/* Skills Preview */}
        <div className="skills">
          {user.skills?.slice(0, 3).map(s => (
            <span key={s}>{s}</span>
          ))}
        </div>

        {/* Recommendation Reasons Stack */}
        {tab === 'suggestions' && entry.reasons && entry.reasons.length > 0 && (
          <div className="recommendationReasons" style={{ margin: "10px 0 4px", display: "flex", flexDirection: "column", gap: "4px", alignItems: "center" }}>
            {entry.reasons.map((r, index) => (
              <span key={index} className="reasonIndicator" style={{ fontSize: "11.5px", color: "#2454d8", background: "#eff6ff", padding: "4px 8px", borderRadius: "4px", display: "inline-block", width: "fit-content", fontWeight: "500", border: "1px dashed #dbeafe" }}>
                {r}
              </span>
            ))}
          </div>
        )}

        <div className="networkActions">
          {tab === 'suggestions' && (
            <button className="primary" disabled={busy === id} onClick={() => action(id, `/api/users/${id}/connection-request`, 'POST')}>
              {busy === id ? 'Sending…' : <><Icon name="user" size={16}/>Connect</>}
            </button>
          )}
          {tab === 'incoming' && (
            <>
              <button className="primary" disabled={busy === id} onClick={() => action(id, `/api/users/connection-requests/${id}/accept`, 'PUT')}>Accept</button>
              <button className="secondary" disabled={busy === id} onClick={() => action(id, `/api/users/connection-requests/${id}`, 'DELETE')}>Reject</button>
            </>
          )}
          {tab === 'sent' && (
            <button className="secondary" disabled={busy === id} onClick={() => action(id, `/api/users/${user._id}/connection-request`, 'DELETE')}>
              Pending · Cancel
            </button>
          )}
          {tab === 'connections' && (
            <button className="secondary" disabled={busy === id} onClick={() => action(id, `/api/users/${id}/connection`, 'DELETE')}>
              Remove connection
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <>
      <section>
        <div className="sectionHead networkHead">
          <div>
            <span className="eyebrow">YOUR NETWORK</span>
            <h1>Build meaningful connections</h1>
            <p className="muted">Discover professionals and manage your connection requests.</p>
          </div>
          <label className="networkSearch">
            <Icon name="search" size={19}/>
            <input placeholder="Search people or skills…" value={query} onChange={e => setQuery(e.target.value)}/>
          </label>
        </div>
        <div className="networkTabs">
          {tabs.map(([key, label]) => (
            <button key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>
              {label}<span>{data[key].length}</span>
            </button>
          ))}
        </div>
        
        {loading ? (
          <div className="peopleGrid">
            {[1, 2, 3].map(i => (
              <div className="card personCard skeleton-card" key={i}>
                <div className="skeleton circle"/>
                <div className="skeleton lines"><i/><i/><i/></div>
              </div>
            ))}
          </div>
        ) : (
          <div className="peopleGrid">{items.map(card)}</div>
        )}
        
        {!loading && !items.length && (
          <div className="card empty">
            <div className="emptyIcon">
              <Icon name={tab === 'suggestions' ? 'sparkles' : 'network'}/>
            </div>
            <h3>
              {tab === 'suggestions' ? "You're all caught up" : 'Nothing here yet'}
            </h3>
            <p>
              {tab === 'suggestions'
                ? "You've explored everyone currently available in your professional network. New recommendations will appear as more professionals join ProConnect."
                : tab === 'incoming'
                  ? 'New connection requests will appear here.'
                  : 'Try another tab or check back soon.'}
            </p>
          </div>
        )}
      </section>
      <Toast message={notice?.message} kind={notice?.kind} onClose={() => setNotice(null)}/>
    </>
  );
}

