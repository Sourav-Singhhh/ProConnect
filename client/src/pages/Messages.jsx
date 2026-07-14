import { useState, useEffect, useRef } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { api } from "../api";
import Avatar from "../components/Avatar";
import Icon from "../components/Icon";
import { getSocket } from "../socket";
import Toast from "../components/Toast";

const relativeTime = (date) => {
  if (!date) return "";
  const minutes = Math.floor((Date.now() - new Date(date)) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
};

export default function Messages() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialConvId = searchParams.get("conversationId");

  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(initialConvId);
  const [messages, setMessages] = useState([]);
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [text, setText] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [sending, setSending] = useState(false);
  const [showMobileChat, setShowMobileChat] = useState(Boolean(initialConvId));
  const [notice, setNotice] = useState(null);

  const messagesEndRef = useRef(null);
  
  const loggedUser = JSON.parse(localStorage.getItem("user") || "{}");
  const myId = loggedUser.id || loggedUser._id;

  // Fetch conversations
  async function loadConversations() {
    try {
      const data = await api("/api/conversations");
      setConversations(data);
    } catch (err) {
      console.error("Failed to load conversations", err);
    } finally {
      setLoadingConvs(false);
    }
  }

  // Fetch messages for active conversation
  async function loadMessages(convId) {
    setLoadingMessages(true);
    try {
      const data = await api(`/api/conversations/${convId}/messages`);
      setMessages(data);
      
      // Mark as read on the backend
      await api(`/api/conversations/${convId}/read`, { method: "PUT" });
      
      // Clear unread counts locally
      setConversations(prev =>
        prev.map(c => c._id === convId ? { ...c, unreadCount: 0 } : c)
      );
    } catch (err) {
      console.error("Failed to load messages", err);
    } finally {
      setLoadingMessages(false);
    }
  }

  // Initial load
  useEffect(() => {
    loadConversations();
  }, []);

  // Sync active conversation when URL param change or component mount
  useEffect(() => {
    if (initialConvId) {
      setActiveConvId(initialConvId);
      setShowMobileChat(true);
    }
  }, [initialConvId]);

  // Load messages whenever active conversation changes
  useEffect(() => {
    if (activeConvId) {
      loadMessages(activeConvId);
    } else {
      setMessages([]);
    }
  }, [activeConvId]);

  // Scroll to bottom on new message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loadingMessages]);

  // Real-time socket message handler
  useEffect(() => {
    const socket = getSocket();
    if (socket) {
      const handleNewMessage = (msg) => {
        // If it belongs to current active conversation
        if (msg.conversation === activeConvId) {
          setMessages(prev => [...prev, msg]);
          // Mark as read on backend
          api(`/api/conversations/${activeConvId}/read`, { method: "PUT" }).catch(err =>
            console.error("Failed to mark message read on socket emit", err)
          );
        } else {
          // Increment unread count for that conversation
          setConversations(prev =>
            prev.map(c => {
              if (c._id === msg.conversation) {
                return {
                  ...c,
                  unreadCount: (c.unreadCount || 0) + 1,
                  lastMessage: msg
                };
              }
              return c;
            })
          );
        }

        // Reorder conversations (move the active conversation to top)
        setConversations(prev => {
          const matched = prev.find(c => c._id === msg.conversation);
          if (matched) {
            const updated = prev.filter(c => c._id !== msg.conversation);
            matched.lastMessage = msg;
            return [matched, ...updated];
          }
          // If conversation wasn't in list, reload all conversations to fetch it
          loadConversations();
          return prev;
        });
      };

      socket.on("new_message", handleNewMessage);
      return () => {
        socket.off("new_message", handleNewMessage);
      };
    }
  }, [activeConvId]);

  // Send message
  async function sendMessage(e) {
    e.preventDefault();
    if (!text.trim() || sending || !activeConvId) return;
    setSending(true);
    try {
      const msg = await api(`/api/conversations/${activeConvId}/messages`, {
        method: "POST",
        body: JSON.stringify({ text })
      });
      setMessages(prev => [...prev, msg]);
      setText("");
      
      // Update lastMessage and conversation ordering locally
      setConversations(prev => {
        const active = prev.find(c => c._id === activeConvId);
        if (active) {
          const updated = prev.filter(c => c._id !== activeConvId);
          active.lastMessage = msg;
          return [active, ...updated];
        }
        return prev;
      });
    } catch (err) {
      setNotice({ message: err.message || "Failed to send message", kind: "error" });
    } finally {
      setSending(false);
    }
  }

  // helper to get the other participant in a conversation
  function getOtherParticipant(conv) {
    return conv.participants?.find(p => String(p._id || p) !== String(myId)) || {};
  }

  // Filter conversations based on query
  const filteredConversations = conversations.filter(conv => {
    const other = getOtherParticipant(conv);
    return other.name?.toLowerCase().includes(searchQuery.toLowerCase());
  });

  const activeConv = conversations.find(c => c._id === activeConvId);
  const activePartner = activeConv ? getOtherParticipant(activeConv) : null;

  function selectConversation(convId) {
    setActiveConvId(convId);
    setSearchParams({ conversationId: convId });
    setShowMobileChat(true);
  }

  function handleBack() {
    setShowMobileChat(false);
    setActiveConvId(null);
    setSearchParams({});
  }

  return (
    <div className="messagesLayout">
      <aside className={`messagesSidebar ${showMobileChat ? "mobile-hidden" : ""}`}>
        <div className="sidebarHeader">
          <h2>Chats</h2>
          <label className="sidebarSearch">
            <Icon name="search" size={17} />
            <input 
              placeholder="Search conversations..." 
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </label>
        </div>
        
        <div className="conversationsList">
          {loadingConvs ? (
            <div className="emptyState"><p>Loading conversations...</p></div>
          ) : filteredConversations.length === 0 ? (
            <div className="emptyState">
              <p>{searchQuery ? "No conversations match search." : "No messages yet. Connect with professionals to start chatting!"}</p>
            </div>
          ) : (
            filteredConversations.map(conv => {
              const other = getOtherParticipant(conv);
              const isSelected = conv._id === activeConvId;
              const hasUnread = conv.unreadCount > 0;
              
              return (
                <div 
                  key={conv._id}
                  className={`conversationRow ${isSelected ? "selected" : ""} ${hasUnread ? "unread" : ""}`}
                  onClick={() => selectConversation(conv._id)}
                >
                  <Avatar name={other.name} src={other.avatar} size="md" />
                  <div className="conversationMeta">
                    <div className="rowTop">
                      <strong>{other.name}</strong>
                      <span className="time">{relativeTime(conv.lastMessage?.createdAt || conv.updatedAt)}</span>
                    </div>
                    <div className="rowBottom">
                      <p className="preview">
                        {conv.lastMessage ? (
                          <>
                            {conv.lastMessage.sender === myId || conv.lastMessage.sender?._id === myId ? "You: " : ""}
                            {conv.lastMessage.text}
                          </>
                        ) : (
                          "No messages yet"
                        )}
                      </p>
                      {hasUnread && <span className="msgUnreadCount">{conv.unreadCount}</span>}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>

      <section className={`messagesChatPanel ${!showMobileChat ? "mobile-hidden" : ""}`}>
        {activeConvId ? (
          <>
            <div className="chatHeader">
              {showMobileChat && (
                <button className="chatBackButton" onClick={handleBack} aria-label="Go back to list">
                  ← Back
                </button>
              )}
              <Avatar name={activePartner?.name} src={activePartner?.avatar} size="sm" />
              <div className="chatHeaderInfo">
                <strong><Link to={`/profile/${activePartner?._id}`}>{activePartner?.name}</Link></strong>
                <p className="muted small">{activePartner?.headline || "ProConnect member"}</p>
              </div>
            </div>
            
            <div className="chatMessagesArea">
              {loadingMessages ? (
                <div className="emptyState"><p>Loading messages...</p></div>
              ) : (
                <div className="messagesStack">
                  {messages.map(msg => {
                    const isSentByMe = String(msg.sender) === String(myId) || String(msg.sender?._id) === String(myId);
                    
                    return (
                      <div key={msg._id} className={`messageBubbleWrapper ${isSentByMe ? "sent" : "received"}`}>
                        <div className="messageBubble">
                          <p>{msg.text}</p>
                          <span className="bubbleTime">{new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>

            <form className="chatComposer" onSubmit={sendMessage}>
              <input 
                placeholder="Write a message..."
                maxLength="2000"
                value={text}
                onChange={e => setText(e.target.value)}
                disabled={sending}
              />
              <button className="primary" disabled={sending || !text.trim()}>
                {sending ? "Sending..." : <><Icon name="send" size={16} /> Send</>}
              </button>
            </form>
          </>
        ) : (
          <div className="emptyChat">
            <div className="emptyIcon"><Icon name="message" size={32} /></div>
            <h3>Your Inbox</h3>
            <p>Select a conversation from the sidebar or visit a professional's profile to start a new chat.</p>
          </div>
        )}
      </section>
      <Toast message={notice?.message} kind={notice?.kind} onClose={() => setNotice(null)} />
    </div>
  );
}
