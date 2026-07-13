import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import Avatar from "../components/Avatar";
import { ProfileSkeleton } from "../components/Skeleton";
import ProfileSections from "../components/ProfileSections";
export default function PublicProfile(){const {userId}=useParams();const [user,setUser]=useState(null);const [error,setError]=useState("");useEffect(()=>{api(`/api/users/profile/${userId}`).then(setUser).catch(e=>setError(e.message))},[userId]);if(error)return <div className="card empty"><h3>Profile unavailable</h3><p>{error}</p></div>;if(!user)return <ProfileSkeleton/>;return <div className="publicProfile"><section className="card profileHero"><div className="profileCover" style={user.coverImage?{backgroundImage:`url(${user.coverImage})`,backgroundSize:"cover",backgroundPosition:"center"}:undefined}/><Avatar name={user.name} src={user.avatar} size="xl" className="profileAvatar"/><div className="profileHeroContent"><h1>{user.name}</h1><p className="profileHeadline">{user.headline||"ProConnect member"}</p></div></section><ProfileSections user={user}/></div>}
