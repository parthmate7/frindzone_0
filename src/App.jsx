import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import toast, { Toaster } from 'react-hot-toast'
import {
  ArrowLeft, ArrowRight, Bell, Bookmark, Check, ChevronDown, Compass, Feather, Heart, Home,
  Image, LogOut, Menu, MessageCircle, MoreHorizontal, Plus, Search, Send, Settings, Shield,
  Smile, Sparkles, UserPlus, Users, X, MapPin, CalendarDays, Camera, LockKeyhole, Mail,
} from 'lucide-react'
import { isBackendConfigured } from './lib/supabase'
import { getLocalSession, onLocalAuthChange, signInLocally, signUpLocally, signOutLocally } from './lib/localAuth'
import { social } from './services/social'
import { people } from './data'

const avatarClasses = {
  peach: 'avatar-peach', blue: 'avatar-blue', lilac: 'avatar-lilac',
  yellow: 'avatar-yellow', mint: 'avatar-mint', rose: 'avatar-rose',
}
const guestUser = { id: 'guest', name: 'Your profile', handle: 'friend', bio: '', location: '', color: 'lilac', emoji: '👋' }
const person = id => people.find(p => p.id === id) || guestUser
const todayLabel = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date()).toUpperCase()
const previewToast = () => toast('Preview mode · connect Supabase to save this for real', { icon: '✨' })

function Avatar({ user, size = 'md', ring = false, onClick }) {
  return <span role="img" aria-label={`${user.name}'s profile`} onClick={onClick} className={`avatar ${avatarClasses[user.color] || 'avatar-lilac'} avatar-${size} ${ring ? 'avatar-ring' : ''}`}>
    {user.avatar_url ? <img src={user.avatar_url} alt="" /> : <span>{user.emoji || user.name?.slice(0, 1)}</span>}
  </span>
}

function Brand({ compact = false }) {
  return <Link to="/" className="brand" aria-label="FriendZone home">
    <span className="brand-icon"><Heart size={20} fill="white" strokeWidth={2.5} /></span>
    {!compact && <span>friend<span className="brand-accent">zone</span></span>}
  </Link>
}

function PreviewNotice() {
  if (isBackendConfigured) return null
  return <div className="preview-notice"><Sparkles size={14} /><span><b>Just looking around?</b> This is a preview space. Your activity won’t be saved.</span><Link to="/settings">Set up</Link></div>
}

const navItems = [
  { to: '/feed', label: 'Home', icon: Home },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/friends', label: 'Friends', icon: Users },
  { to: '/messages', label: 'Messages', icon: MessageCircle },
  { to: '/notifications', label: 'Notifications', icon: Bell },
]

function SideNav({ active, user }) {
  return <aside className="side-nav">
    <Brand />
    <div className="nav-section-label">YOUR SPACE</div>
    <nav>{navItems.map(item => <Link key={item.to} to={item.to} className={`nav-link ${active === item.to ? 'active' : ''}`}>
      <item.icon size={19} strokeWidth={1.9} /><span>{item.label}</span>{item.badge && <i>{item.badge}</i>}
    </Link>)}</nav>
    <div className="sidebar-bottom">
      <Link to="/settings" className="nav-link"><Settings size={19} /><span>Settings</span></Link>
      <Link to={`/profile/${user.handle}`} className="mini-profile"><Avatar user={user} size="sm" /><span><b>{user.name}</b><small>@{user.handle}</small></span><MoreHorizontal size={18} /></Link>
    </div>
  </aside>
}

function QuickAdd({ profile }) {
  const [friendship, setFriendship] = useState(null)
  useEffect(() => {
    if (!isBackendConfigured) return
    let active = true
    social.getFriendshipState(profile.id).then(value => { if (active) setFriendship(value) }).catch(e => { if (active) toast.error(e.message) })
    return () => { active = false }
  }, [profile.id])
  const send = async () => {
    try {
      if (friendship?.status === 'pending' && friendship.direction === 'outgoing') {
        if (isBackendConfigured) await social.cancelFriendRequest(friendship.id)
        setFriendship(null)
        isBackendConfigured ? toast.success('Friend request cancelled.') : null
      } else {
        if (isBackendConfigured) await social.sendFriendRequest(profile.id)
        setFriendship({ status: 'pending', direction: 'outgoing' })
        if (isBackendConfigured) toast.success('Friend request sent!') 
      }
    } catch (e) { toast.error(e.message) }
  }
  const sent = friendship?.status === 'pending' && friendship.direction === 'outgoing'
  const unavailable = friendship?.status === 'accepted' || friendship?.direction === 'incoming' || friendship?.status === 'declined'
  return <button className="add-small" onClick={send} disabled={unavailable} aria-label={sent ? `Cancel friend request to ${profile.name}` : `Add ${profile.name}`}><span className="sr-only">{sent ? 'Cancel request' : unavailable ? 'Friendship already exists' : 'Add friend'}</span>{sent ? <X size={16} /> : unavailable ? <Check size={16} /> : <Plus size={17} />}</button>
}

function RightRail({ realMode }) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  return <aside className="right-rail">
    <form className="rail-search" onSubmit={e => { e.preventDefault(); navigate(`/search?q=${encodeURIComponent(query)}`) }}><Search size={17} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Find your people" aria-label="Find your people" /><kbd>⌘ K</kbd></form>
    <section className="rail-discover"><span className="prompt-sparkle">✳</span><h3>{realMode ? 'Good people are closer than you think.' : 'Your community starts with you.'}</h3><p>{realMode ? 'Take a little look around and meet your community.' : 'Create an account, then explore real people and moments.'}</p><Link to="/explore">Explore people <ArrowRight size={14} /></Link></section>
    <footer className="rail-footer"><Link to="/">About</Link> · <Link to="/explore">Community</Link> · <Link to="/privacy">Privacy</Link> · <Link to="/terms">Terms</Link><br />© 2025 FriendZone, made for your people.</footer>
  </aside>
}

function MobileNav({ active, user }) {
  return <nav className="mobile-nav">{[
    { to: '/feed', icon: Home, name: 'Home' }, { to: '/explore', icon: Compass, name: 'Explore' },
    { to: '/create', icon: Plus, name: 'Share' }, { to: '/messages', icon: MessageCircle, name: 'Chats' },
    { to: `/profile/${user.handle}`, icon: Users, name: 'You' },
  ].map(item => <Link key={item.to} to={item.to} className={active === item.to ? 'selected' : ''}><item.icon size={21} /><span>{item.name}</span></Link>)}</nav>
}

function AppLayout({ children, user }) {
  const { pathname } = useLocation()
  const active = pathname.startsWith('/profile') ? '' : pathname
  return <div className="app-shell">
    <SideNav active={active} user={user} />
    <div className="mobile-top"><Brand compact /><span>Your little corner of the internet <span className="top-heart">♡</span></span><Link to="/notifications"><Bell size={20} /></Link></div>
    <main className="main-column"><PreviewNotice />{children}</main>
    <MobileNav active={active} user={user} />
  </div>
}

function AppPage({ children, authLoading, session, user }) {
  const location = useLocation()
  if (authLoading) return <div className="loading-state"><span className="loader" /> Checking your account…</div>
  if (isBackendConfigured && !session) return <Navigate to="/login" state={{ from: location }} replace />
  return <AppLayout user={user}>{children}</AppLayout>
}

function StoryStrip({ stories: storyItems, user, onOpen, onCreate }) {
  return <section className="stories-card">
    <div className="story-header">    <div><h2>Little moments</h2><p>A peek at your people’s day</p></div><button className="text-button" onClick={() => storyItems[0] ? onOpen(storyItems[0]) : toast('Your people’s stories will show up here when they share one.')}>See all <ArrowRight size={15} /></button></div>
    <div className="story-list">
      <button className="story-item create-story" onClick={onCreate}><span className="story-avatar story-add"><Avatar user={user} size="lg" /><i><Plus size={13} /></i></span><span>Your story</span></button>
      {storyItems.map((s, i) => {
        const author = s.person || s
        return <button key={s.id} className="story-item" onClick={() => onOpen(s)}><span className={`story-avatar ${i === 2 ? 'seen' : ''}`}><Avatar user={author} size="lg" ring /></span><span>{author.name.split(' ')[0]}</span></button>
      })}
    </div>
  </section>
}

function StoryViewer({ story, onClose }) {
  const author = story.person || story
  return <div className="modal-backdrop" role="presentation" onClick={onClose}><motion.section className="story-viewer" role="dialog" aria-modal="true" aria-label={`${author.name}'s story`} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} onClick={e => e.stopPropagation()}>
    {story.image_url ? <img src={story.image_url} alt="Friend's story" /> : <div className={`story-art story-art-${author.color || 'peach'}`}><span>✿</span><p>{author.bio || 'A little moment from today.'}</p></div>}
    <div className="story-viewer-top"><Avatar user={author} size="sm" /><span><b>{author.name}</b><small>{story.created_at ? new Date(story.created_at).toLocaleString() : 'just now'}</small></span><button aria-label="Close story" onClick={onClose}><X size={20} /></button></div>
    <div className="story-progress"><i /></div>
  </motion.section></div>
}

function StoryComposer({ user, onClose, onCreated }) {
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState('')
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(false)
  const selectImage = event => {
    const image = event.target.files?.[0]
    if (!image) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(image.type)) return toast.error('Choose a JPG, PNG, or WebP image.')
    if (image.size > 5 * 1024 * 1024) return toast.error('Images need to be smaller than 5 MB.')
    setFile(image); setPreview(URL.createObjectURL(image))
  }
  const submit = async event => {
    event.preventDefault()
    if (!file) return toast.error('Add a photo to share your story.')
    setLoading(true)
    try {
      const created = isBackendConfigured ? await social.createStory({ image: file, text }) : { id: `preview-${Date.now()}`, person: user, image_url: preview, text, created_at: new Date().toISOString() }
      onCreated(created)
      toast(isBackendConfigured ? 'Your story is up for 24 hours!' : 'Story added in this preview only.', { icon: '✨' })
      onClose()
    } catch (e) { toast.error(e.message) }
    finally { setLoading(false) }
  }
  return <div className="modal-backdrop" role="presentation" onClick={onClose}><motion.form className="story-composer" onSubmit={submit} role="dialog" aria-modal="true" aria-label="Create a story" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} onClick={e => e.stopPropagation()}>
    <header><div><span className="eyebrow">A LITTLE MOMENT</span><h2>Share a story</h2></div><button type="button" aria-label="Close" onClick={onClose}><X size={19} /></button></header>
    <label className="story-upload">{preview ? <img src={preview} alt="Story preview" /> : <><Image size={25} /><b>Add a photo</b><small>JPG, PNG, WebP · up to 5 MB</small></>}<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={selectImage} /></label>
    <textarea rows="2" maxLength="240" placeholder="Add a little note…" value={text} onChange={e => setText(e.target.value)} />
    <button className="primary-button" disabled={!file || loading}>{loading ? 'Sharing…' : 'Share story'}<ArrowRight size={15} /></button>
  </motion.form></div>
}

function ComposeBox({ onCreate, user }) {
  const [text, setText] = useState('')
  const navigate = useNavigate()
  const submit = e => {
    e.preventDefault()
    if (!text.trim()) return toast.error('Add a few words before sharing.')
    onCreate(text)
    setText('')
  }
  return <form className="compose-card" onSubmit={submit}>
    <Avatar user={user} size="md" />
    <div className="compose-content"><textarea value={text} onChange={e => setText(e.target.value)} placeholder={`What’s on your mind, ${user.name.split(' ')[0]}?`} aria-label="Write a post" rows="1" />
      <div className="compose-footer"><div><button type="button" onClick={() => navigate('/create')}><Image size={17} /> Photo</button><button type="button" onClick={() => setText(current => `${current}${current ? ' ' : ''}Feeling grateful ✨`)}><Smile size={17} /> Feeling</button></div><button className="primary-button compose-submit" disabled={!text.trim()}><Feather size={15} /> Share</button></div>
    </div>
  </form>
}

function PostCard({ post, savedIds, onSave, user }) {
  const author = typeof post.user === 'string' ? person(post.user) : post.user || post.profiles || person('mira')
  const [liked, setLiked] = useState(() => localStorage.getItem(`friendzone.liked.${post.id}`) === '1')
  const [localSaved, setLocalSaved] = useState(false)
  const saved = savedIds ? savedIds.includes(post.id) : localSaved
  const [menuOpen, setMenuOpen] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [comment, setComment] = useState('')
  const [showComment, setShowComment] = useState(false)
  const [commentTotal, setCommentTotal] = useState(() => Number(localStorage.getItem(`friendzone.commentTotal.${post.id}`) || post.comments || 0))
  const [localComments, setLocalComments] = useState(() => { try { return JSON.parse(localStorage.getItem(`friendzone.comments.${post.id}`) || '[]') } catch { return [] } })
  const [comments, setComments] = useState([])
  const [commentsLoaded, setCommentsLoaded] = useState(!isBackendConfigured)
  const [commentsLoading, setCommentsLoading] = useState(false)
  useEffect(() => { localStorage.setItem(`friendzone.liked.${post.id}`, liked ? '1' : '0') }, [liked, post.id])
  useEffect(() => { localStorage.setItem(`friendzone.commentTotal.${post.id}`, String(commentTotal)) }, [commentTotal, post.id])
  const toggleComments = async () => {
    const opening = !showComment
    setShowComment(opening)
    if (!opening || commentsLoaded || !isBackendConfigured) return
    setCommentsLoading(true)
    try { setComments(await social.getComments(post.id)); setCommentsLoaded(true) }
    catch (e) { toast.error(e.message) }
    finally { setCommentsLoading(false) }
  }
  const like = async () => {
    try { if (isBackendConfigured) await social.toggleLike(post.id, liked); setLiked(!liked); if (!liked) toast.success('A little love sent 💛') }
    catch (e) { toast.error(e.message) }
  }
  const submitComment = async e => {
    e.preventDefault()
    if (!comment.trim()) return
    try {
      if (isBackendConfigured) await social.addComment(post.id, comment)
      else 
      setLocalComments(current => [...current, { id: Date.now(), content: comment.trim(), author: user || person('mira') }])
      setCommentTotal(total => total + 1)
      setComment(''); setShowComment(false)
    } catch (e) { toast.error(e.message) }
  }
  const share = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}/feed#post-${post.id}`)
      toast.success('Link copied — share it with your people.')
    } catch { toast('This moment is ready to share with your people.', { icon: '💌' }) }
  }
  if (hidden) return null
  return <article className="post-card" id={`post-${post.id}`}>
    <header className="post-author"><Link to={`/profile/${author.handle}`}><Avatar user={author} size="md" /></Link><div><Link className="author-name" to={`/profile/${author.handle}`}>{author.name}<span className="verified">✦</span></Link><span className="post-meta">{post.time || 'just now'}{post.place && <> <span>·</span> <MapPin size={12} /> {post.place}</>}</span></div><div className="post-menu-wrap"><button className="icon-button post-menu" aria-label="Post options" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}><MoreHorizontal size={21} /></button>{menuOpen && <div className="post-options-menu"><button onClick={share}>Copy post link</button><button onClick={() => { setHidden(true); toast('This moment is hidden from your feed.') }}>Hide this moment</button>{(post.user?.id === user?.id || post.user === user?.id || post.author_id === user?.id) && <button onClick={async () => { try { if (isBackendConfigured) await social.deletePost(post.id); else { const stored = JSON.parse(localStorage.getItem('friendzone.posts') || '[]'); localStorage.setItem('friendzone.posts', JSON.stringify(stored.filter(p => p.id !== post.id))) } setHidden(true); toast.success('Post deleted.') } catch (e) { toast.error(e.message) } }}>Delete post</button>}</div>}</div></header>
    <p className="post-copy">{post.text || post.content}</p>
    {post.image_url && <div className="post-image"><img src={post.image_url} alt={`Moment shared by ${author.name}`} /></div>}
    {post.art && <div className={`post-art art-${post.art}`} role="img" aria-label={`${post.art} moment shared by ${author.name}`}>
      <div className="art-grain" />
      {post.art === 'flowers' && <><div className="flower-word">a little<br /><em>sunshine</em></div><div className="flower-stems"><i>✿</i><i>✿</i><i>✿</i><i>✿</i><i>✿</i></div><div className="vase" /></>}
      {post.art === 'bread' && <><div className="bread-sun" /><div className="bread-shape">⌁</div><div className="bread-caption">SLOW<br />MORNINGS</div></>}
      {post.art === 'water' && <><div className="water-sun" /><div className="water-caption">TAKE THE<br /><em>long way</em></div><div className="waterline" /></>}
    </div>}
    <div className="post-stats"><span><span className="tiny-heart">♥</span> {Number(post.likes || 0) + (liked ? 1 : 0)} lovely people</span><button onClick={toggleComments}>{commentTotal} thoughts</button></div>
    <div className="post-actions"><button onClick={like} className={liked ? 'is-liked' : ''}><Heart size={19} fill={liked ? 'currentColor' : 'none'} /> <span>{liked ? 'Loved' : 'Love'}</span></button><button onClick={toggleComments}><MessageCircle size={19} /><span>Comment</span></button><button onClick={share}><Send size={18} /><span>Send</span></button><button aria-label={saved ? 'Remove saved post' : 'Save post'} className={`save-action ${saved ? 'is-saved' : ''}`} onClick={async () => {
      try {
        if (isBackendConfigured) await social.toggleSave(post.id, saved)
        setLocalSaved(!saved)
        onSave?.(post, !saved)
        if (!isBackendConfigured) { /* no toast */ }
        else toast.success(saved ? 'Removed from your saved moments.' : 'Saved for a little later.')
      } catch (e) { toast.error(e.message) }
    }}><Bookmark size={19} fill={saved ? 'currentColor' : 'none'} /></button></div>
    {showComment && <section className="comments-panel" aria-label="Comments">{commentsLoading && <div className="comments-loading">Loading thoughts…</div>}{comments.map(item => <div className="local-comment" key={item.id}><Avatar user={item.author} size="xs" /><span><b>{item.author.name}</b> {item.content}</span></div>)}{localComments.map(item => <div className="local-comment" key={item.id}><Avatar user={item.author} size="xs" /><span><b>{item.author.name}</b> {item.content}</span></div>)}</section>}
    {showComment && <form className="comment-box" onSubmit={submitComment}><Avatar user={user || person('mira')} size="sm" /><input value={comment} onChange={e => setComment(e.target.value)} placeholder="Leave a kind thought…" aria-label="Write a comment" maxLength="1000" /><button disabled={!comment.trim()} aria-label="Send comment"><ArrowRight size={17} /></button></form>}
  </article>
}

function Feed({ posts, setPosts, user, savedIds, onSave }) {
  const [tab, setTab] = useState('For you')
  const [followingPosts, setFollowingPosts] = useState(null)
  const [followingLoading, setFollowingLoading] = useState(false)
  const [storyItems, setStoryItems] = useState([])
  const [storyOpen, setStoryOpen] = useState(null)
  const [storyComposer, setStoryComposer] = useState(false)
  useEffect(() => {
    if (!isBackendConfigured) return
    let active = true
    social.getStories().then(data => { if (active) setStoryItems(data) }).catch(e => { if (active) toast.error(e.message) })
    return () => { active = false }
  }, [])
  useEffect(() => {
    if (tab !== 'Following' || !isBackendConfigured) return
    let active = true
    setFollowingLoading(true)
    social.getPosts(true).then(data => { if (active) setFollowingPosts(data) }).catch(e => { if (active) { setFollowingPosts([]); toast.error(e.message) } }).finally(() => active && setFollowingLoading(false))
    return () => { active = false }
  }, [tab])
  const viewStory = async story => {
    if (isBackendConfigured && story.id) {
      try { await social.viewStory(story.id) } catch (e) { toast.error(e.message) }
    }
    setStoryOpen(story)
  }
  const displayedPosts = tab === 'Following' ? (isBackendConfigured ? followingPosts || [] : []) : posts
  const addPost = async text => {
    const newPost = { id: `local-${Date.now()}`, user, time: 'just now', text, likes: 0, comments: 0 }
    let createdPost = newPost
    if (isBackendConfigured) {
      try { createdPost = await social.createPost({ content: text }) } catch (e) { return toast.error(e.message) }
      toast.success('Your moment is out there!')
    } else toast('Added to this preview only · it won’t be saved.', { icon: '✨' })
    setPosts(current => [createdPost, ...current])
  }
  return <>  <header className="page-heading feed-heading"><div><span className="eyebrow">{todayLabel}</span><h1>Your people, <em>your place.</em></h1><p>A little hello goes a long way.</p></div><button className="circle-action" aria-label="Create a post" onClick={() => document.querySelector('.compose-content textarea')?.focus()}><Plus size={20} /></button></header>
    <StoryStrip stories={storyItems} user={user} onOpen={viewStory} onCreate={() => setStoryComposer(true)} />
    <ComposeBox onCreate={addPost} user={user} />
    <div className="feed-filter"><div><button className={tab === 'For you' ? 'current' : ''} onClick={() => setTab('For you')}>For you</button><button className={tab === 'Following' ? 'current' : ''} onClick={() => setTab('Following')}>Following</button></div><button className="filter-sort" onClick={() => toast('Showing the newest moments first.')}>Recent <ChevronDown size={15} /></button></div>
    {followingLoading ? <div className="loading-state"><span className="loader" /> Gathering your people…</div> : displayedPosts.length ? displayedPosts.map(post => <PostCard key={post.id} post={post} user={user} savedIds={savedIds} onSave={onSave} />) : <EmptyState title="A little quiet in here" text="Follow a few people and their moments will find their way here." icon={Heart} action="Explore people" to="/explore" />}
    <div className="feed-end"><span>✿</span><p>You’re all caught up with your people.</p></div>
    {storyOpen && <StoryViewer story={storyOpen} onClose={() => setStoryOpen(null)} />}
    {storyComposer && <StoryComposer user={user} onClose={() => setStoryComposer(false)} onCreated={story => setStoryItems(current => [story, ...current])} />}
  </>
}

function EmptyState({ title, text, icon: Icon = Sparkles, action, to = '/explore' }) {
  return <div className="empty-state"><span className="empty-icon"><Icon size={22} /></span><h3>{title}</h3><p>{text}</p>{action && <Link className="primary-button" to={to}>{action}<ArrowRight size={15} /></Link>}</div>
}

function PageTitle({ eyebrow, title, description, children }) {
  return <header className="page-heading"><div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<h1>{title}</h1>{description && <p>{description}</p>}</div>{children}</header>
}

function Explore() {
  const [query, setQuery] = useState('')
  const [profiles, setProfiles] = useState([])
  const [searchLoading, setSearchLoading] = useState(isBackendConfigured)
  useEffect(() => {
    if (!isBackendConfigured) return
    let active = true
    const timer = setTimeout(() => {
      setSearchLoading(true)
      social.searchProfiles(query).then(data => { if (active) setProfiles(data) }).catch(e => { if (active) { setProfiles([]); toast.error(e.message) } }).finally(() => active && setSearchLoading(false))
    }, 180)
    return () => { active = false; clearTimeout(timer) }
  }, [query])
  const results = isBackendConfigured ? profiles : []
  return <><PageTitle eyebrow="PEOPLE" title={<>Find your people.</>} description="Search by name or username." />
    <div className="search-field"><Search size={18} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search people…" autoComplete="off" /></div>
    {searchLoading ? <div className="loading-state"><span className="loader" /> Finding your people…</div> : results.length ? <div className="people-list">{results.map((p) => <PersonRow key={p.id} user={p} />)}</div> : <EmptyState title="No people found" text="Try another name." />}</>
}

function PersonRow({ user, note, mode = 'add', onRemove, onRespond }) {
  const [connected, setConnected] = useState(false)
  const [following, setFollowing] = useState(mode === 'following')
  const [friendship, setFriendship] = useState(null)
  useEffect(() => {
    if (!isBackendConfigured || mode !== 'add') return
    let active = true
    social.getFriendshipState(user.id).then(value => { if (active) setFriendship(value) }).catch(e => { if (active) toast.error(e.message) })
    return () => { active = false }
  }, [mode, user.id])
  const connect = async () => {
    if (!isBackendConfigured) { setConnected(!connected); return  }
    try {
      if (friendship?.status === 'pending' && friendship.direction === 'outgoing') {
        await social.cancelFriendRequest(friendship.id)
        setFriendship(null)
        toast.success('Friend request cancelled.')
      } else {
        await social.sendFriendRequest(user.id)
        setFriendship({ status: 'pending', direction: 'outgoing' })
        toast.success('Friend request sent!')
      }
    } catch (e) { toast.error(e.message) }
  }
  const respond = async status => {
    try {
      if (isBackendConfigured) await social.respondToFriendRequest(user.friendshipId, status)
      onRespond?.(user.friendshipId)
      setConnected(true)
      if (isBackendConfigured) toast.success(status === 'accepted' ? `${user.name} is now your friend.` : 'Request dismissed.') 
    } catch (e) { toast.error(e.message) }
  }
  return <article className="person-row"><Link to={`/profile/${user.handle}`}><Avatar user={user} size="lg" /></Link><div className="person-row-info"><Link to={`/profile/${user.handle}`}><b>{user.name}</b> <span>@{user.handle}</span></Link><p>{user.bio}</p><small>{note}</small></div>{mode === 'requests' ? connected ? <span className="accepted-note"><Check size={14} /> Done</span> : <div className="request-actions"><button className="primary-button" onClick={() => respond('accepted')}>Accept</button><button className="outline-button" onClick={() => respond('declined')}>Ignore</button></div> : mode === 'friend' ? <div className="request-actions"><Link className="outline-button" to={`/profile/${user.handle}`}>Profile</Link><Link className="outline-button" to={`/messages?to=${user.id}`}><MessageCircle size={14} /> Message</Link><button className="outline-button" onClick={async () => {
    try {
      if (isBackendConfigured) await social.removeFriendship(user.friendshipId)
      setConnected(true)
      onRemove?.(user.friendshipId || user.id)
      toast.success(isBackendConfigured ? 'Friend removed.' : 'Preview only · this isn’t saved.')
    } catch (e) { toast.error(e.message) }
  }}>{connected ? 'Removed' : 'Remove friend'}</button></div> : mode === 'following' ? <button className="outline-button" onClick={async () => {
    try { if (isBackendConfigured) await social.setFollowing(user.id, following); setFollowing(!following); toast.success(following ? 'You unfollowed this person.' : 'You’re following along!') } catch (e) { toast.error(e.message) }
  }}>{following ? <>Following <Check size={14} /></> : <><UserPlus size={14} /> Follow</>}</button> : friendship?.status === 'accepted' ? <span className="accepted-note"><Check size={14} /> Friends</span> : friendship?.status === 'pending' && friendship.direction === 'incoming' ? <Link className="outline-button" to="/requests">Respond</Link> : friendship?.status === 'declined' ? <span className="accepted-note">Declined</span> : <button className={`outline-button ${connected || friendship?.status === 'pending' ? 'connected' : ''}`} onClick={connect}>{connected || friendship?.status === 'pending' ? <><X size={16} /> Cancel request</> : <><UserPlus size={16} /> Add friend</>}</button>}</article>
}

function ProfilePage({ posts, session, savedIds, onSave, user }) {
  const { handle = 'friend' } = useParams()
  const [profile, setProfile] = useState(() => isBackendConfigured ? { id: '', name: 'Loading profile', handle, bio: '', color: 'lilac', emoji: '👋' } : session?.user ? guestUser : null)
  const [stats, setStats] = useState(null)
  const own = Boolean(profile && (session ? profile.id === session.user.id : profile.id === 'mira'))
  const [following, setFollowing] = useState(false)
  const [friendship, setFriendship] = useState(null)
  useEffect(() => {
    let active = true
    if (!isBackendConfigured) {
      const ownProfile = session?.user ? {
        id: session.user.id,
        handle: session.user.user_metadata?.username || handle,
        name: session.user.user_metadata?.display_name || 'Your profile',
        bio: '',
        location: '',
        color: 'lilac',
        emoji: '👋',
      } : null
      setProfile(handle === ownProfile?.handle ? ownProfile : session?.user ? ownProfile : null)
      return () => { active = false }
    }
    setProfile({ id: '', name: 'Loading profile', handle, bio: '', color: 'lilac', emoji: '👋' })
    social.getProfile(handle)
      .then(p => { if (active) setProfile(p) })
      .catch(() => { if (active) { setProfile(null); toast.error('Could not load this profile.') } })
    return () => { active = false }
  }, [handle])
  useEffect(() => {
    if (!isBackendConfigured || !profile?.id || !profile.id.includes('-')) return
    let active = true
    social.getProfileStats(profile.id).then(result => { if (active) setStats(result) }).catch(e => { if (active) toast.error(e.message) })
    return () => { active = false }
  }, [profile.id])
  useEffect(() => {
    if (!isBackendConfigured || !profile?.id || !session?.user?.id || profile.id === session.user.id) {
      setFollowing(false)
      return
    }
    let active = true
    social.getFollowingState(profile.id).then(value => { if (active) setFollowing(value) }).catch(e => { if (active) toast.error(e.message) })
    return () => { active = false }
  }, [profile.id, session?.user?.id])
  useEffect(() => {
    if (!isBackendConfigured || !profile?.id || !session?.user?.id || profile.id === session.user.id) {
      setFriendship(null)
      return
    }
    let active = true
    social.getFriendshipState(profile.id).then(value => { if (active) setFriendship(value) }).catch(e => { if (active) toast.error(e.message) })
    return () => { active = false }
  }, [profile.id, session?.user?.id])
  if (!profile) return <><PageTitle eyebrow="THE COMMUNITY" title={<>This profile <em>isn’t here.</em></>} description="It may have moved or been removed." /><EmptyState title="We couldn’t find this person" text="Try another name or explore your community." action="Explore people" /></>
  const toggleFollow = async () => {
    if (!isBackendConfigured) { setFollowing(!following); return  }
    try { await social.setFollowing(profile.id, following); setFollowing(!following); toast.success(following ? 'You unfollowed this person.' : 'You’re following along!') }
    catch (e) { toast.error(e.message) }
  }
  const friendAction = async status => {
    try {
      if (!friendship) {
        await social.sendFriendRequest(profile.id)
        setFriendship({ status: 'pending', direction: 'outgoing' })
        toast.success('Friend request sent!')
      } else if (friendship.status === 'pending' && friendship.direction === 'outgoing') {
        await social.cancelFriendRequest(friendship.id)
        setFriendship(null)
        toast.success('Friend request cancelled.')
      } else if (friendship.status === 'pending' && friendship.direction === 'incoming') {
        await social.respondToFriendRequest(friendship.id, status)
        setFriendship(status === 'accepted' ? { ...friendship, status } : { ...friendship, status })
        if (status === 'accepted') setStats(current => current ? { ...current, friends: current.friends + 1 } : current)
        toast.success(status === 'accepted' ? `${profile.name} is now your friend.` : 'Request declined.')
      } else if (friendship.status === 'accepted') {
        await social.removeFriendship(friendship.id)
        setFriendship(null)
        setStats(current => current ? { ...current, friends: Math.max(0, current.friends - 1) } : current)
        toast.success('Friend removed.')
      }
    } catch (e) { toast.error(e.message) }
  }
  return <><div className={`profile-cover cover-${profile.color}`} style={profile.cover_url ? { backgroundImage: `url("${profile.cover_url}")` } : undefined}>{!profile.cover_url && <div className="cover-stamp">✳</div>}{own && <Link className="cover-camera" to="/edit-profile" aria-label="Change cover"><Camera size={17} /></Link>}</div>
    <div className="profile-header"><Avatar user={profile} size="xl" /><div className="profile-buttons">{own ? <Link to="/edit-profile" className="outline-button"><Feather size={15} /> Edit profile</Link> : <><button className="primary-button" onClick={toggleFollow}>{following ? <Check size={16} /> : <UserPlus size={16} />}{following ? 'Following' : 'Follow'}</button>
      {friendship?.status === 'accepted' ? <button className="outline-button" onClick={() => friendAction()}><Check size={15} /> Friends · Remove</button>
        : friendship?.status === 'pending' && friendship.direction === 'incoming' ? <><button className="primary-button" onClick={() => friendAction('accepted')}>Accept request</button><button className="outline-button" onClick={() => friendAction('declined')}>Decline</button></>
          : friendship?.status === 'pending' ? <button className="outline-button" onClick={() => friendAction()}>Cancel request</button>
            : friendship?.status === 'declined' ? <button className="outline-button" disabled>Request declined</button>
              : <button className="outline-button" onClick={() => friendAction()}><UserPlus size={15} /> Add friend</button>}
      <Link className="outline-button" to={`/messages?to=${profile.id}`}><MessageCircle size={16} /> Message</Link></>}</div></div>
    <div className="profile-details"><h1>{profile.name} <span className="verified">✦</span></h1><p className="profile-handle">@{profile.handle}</p><p className="profile-bio">{profile.bio}</p><div className="profile-meta"><span><MapPin size={15} /> {profile.location || 'Somewhere lovely'}</span><span><CalendarDays size={15} /> Joined {profile.created_at ? new Date(profile.created_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : 'May 2023'}</span></div><div className="profile-counts"><span><b>{stats ? stats.friends : isBackendConfigured ? '—' : '—'}</b> friends</span><span><b>{stats ? stats.followers : isBackendConfigured ? '—' : '—'}</b> followers</span><span><b>{stats ? stats.following : isBackendConfigured ? '—' : '—'}</b> following</span></div></div>

    {(own ? posts.filter(p => p.user?.id === profile.id || p.user === profile.id || p.user === 'mira') : posts.filter(p => p.user?.id === profile.id || p.user === profile.id)).length ? (own ? posts.filter(p => p.user?.id === profile.id || p.user === profile.id || p.user === 'mira') : posts.filter(p => p.user?.id === profile.id || p.user === profile.id)).map(p => <PostCard key={p.id} post={p} user={user} savedIds={savedIds} onSave={onSave} />) : <EmptyState title="A fresh little start" text={own ? 'Your shared moments will find a home here.' : `${profile.name.split(' ')[0]} hasn’t shared a moment yet.`} icon={Feather} action={own ? 'Share a moment' : null} to="/create" />}
  </>
}

function GenericPeoplePage({ type }) {
  const configs = {
    friends: ['YOUR CIRCLE', 'Friends', 'The people who make ordinary days better.'],
    requests: ['YOUR CIRCLE', 'Friend requests', 'A few new hellos are waiting.'],
    following: ['YOUR CIRCLE', 'People you follow', 'Keep up with good people.'],
  }
  const [titleEye, title, desc] = configs[type] || configs.friends
  const [filter, setFilter] = useState('')
  const [peopleList, setPeopleList] = useState([])
  const [loading, setLoading] = useState(isBackendConfigured)
  const [requestCount, setRequestCount] = useState(0)
  useEffect(() => {
    if (!isBackendConfigured) return
    let active = true
    const requestsPromise = social.getFriendRequests()
    requestsPromise.then(result => { if (active) setRequestCount(result.length) }).catch(e => { if (active) toast.error(e.message) })
    const fetchList = type === 'requests' ? () => requestsPromise : type === 'following' ? social.getFollowing : social.getFriends
    setLoading(true)
    fetchList().then(result => { if (active) setPeopleList(result) }).catch(e => { if (active) { setPeopleList([]); toast.error(e.message) } }).finally(() => active && setLoading(false))
    return () => { active = false }
  }, [type])
  const list = peopleList.filter(p => p.name?.toLowerCase().includes(filter.toLowerCase()))
  return <><PageTitle eyebrow={titleEye} title={title} description={desc}><button className="circle-action" onClick={() => toast('Find a new friend in Explore.')}><UserPlus size={18} /></button></PageTitle>
    <div className="profile-tabs"><Link className={type === 'friends' ? 'selected' : ''} to="/friends">All friends</Link><Link className={type === 'requests' ? 'selected' : ''} to="/requests">Requests <span className="tab-count">{requestCount}</span></Link><Link className={type === 'following' ? 'selected' : ''} to="/following">Following</Link></div>
    <div className="search-field compact-search"><Search size={17} /><input placeholder={`Search ${title.toLowerCase()}…`} value={filter} onChange={e => setFilter(e.target.value)} /></div>
    {loading ? <div className="loading-state"><span className="loader" /> Gathering your people…</div> : list.length ? <div className="people-list">{list.map(p => <PersonRow key={p.friendshipId || p.id} user={p} mode={type === 'requests' ? 'requests' : type === 'following' ? 'following' : 'friend'} onRespond={id => { setPeopleList(current => current.filter(person => person.friendshipId !== id)); setRequestCount(current => Math.max(0, current - 1)) }} onRemove={id => setPeopleList(current => current.filter(person => person.friendshipId !== id && person.id !== id))} note={type === 'requests' ? 'Would love to be your friend' : 'Connected with you'} />)}</div> : <EmptyState title={`No ${title.toLowerCase()} here yet`} text="You can meet some wonderful people in Explore." action="Explore people" />}
  </>
}

function Notifications() {
  const items = []
  const [liveItems, setLiveItems] = useState(null)
  const [previewRead, setPreviewRead] = useState(false)
  useEffect(() => {
    if (!isBackendConfigured) return
    let active = true
    social.getNotifications().then(data => { if (active) setLiveItems(data) }).catch(e => { if (active) { setLiveItems([]); toast.error(e.message) } })
    return () => { active = false }
  }, [])
  const markRead = async () => {
    try {
      if (isBackendConfigured) { await social.markNotificationsRead(); setLiveItems(current => current?.map(item => ({ ...item, read_at: new Date().toISOString() }))) }
      else setPreviewRead(true)
      toast.success('You’re all caught up!')
    } catch (e) { toast.error(e.message) }
  }
  const visibleItems = isBackendConfigured ? (liveItems || []) : items
  const iconFor = kind => kind === 'like' ? Heart : kind === 'comment' ? MessageCircle : kind === 'friend_request' ? UserPlus : Sparkles
  const textFor = item => {
    const name = isBackendConfigured ? item.actor?.display_name || 'A friend' : null
    if (!isBackendConfigured) return item.text
    if (item.kind === 'like') return <><b>{name}</b> loved your moment.</>
    if (item.kind === 'comment') return <><b>{name}</b> left a thought on your post.</>
    if (item.kind === 'friend_request') return <><b>{name}</b> sent you a friend request.</>
    if (item.kind === 'friend_accepted') return <><b>{name}</b> accepted your friend request.</>
    if (item.kind === 'message') return <><b>{name}</b> sent you a message.</>
    return <><b>{name}</b> started following you.</>
  }
  return <><PageTitle eyebrow="A LITTLE SOMETHING" title={<>Your <em>notifications.</em></>} description="The little things happening around your circle." /><div className="notification-tools"><button onClick={markRead}>Mark all as read</button></div>{visibleItems.length ? <div className="notification-list">{visibleItems.map((n, i) => {
    const Icon = isBackendConfigured ? iconFor(n.kind) : n.icon
    const actor = isBackendConfigured ? n.actor ? { ...n.actor, handle: n.actor.username, name: n.actor.display_name, color: 'lilac', emoji: '🌼' } : person('mira') : n.user
    return <article key={n.id || i} className={`notification-row ${isBackendConfigured ? !n.read_at ? 'unread' : '' : !previewRead && i < 2 ? 'unread' : ''}`}><div className={`notification-kind kind-${isBackendConfigured ? n.kind === 'like' ? 'rose' : n.kind === 'friend_request' ? 'lav' : 'gold' : n.color}`}><Icon size={17} /></div><Avatar user={actor} size="md" /><div className="notification-copy"><p>{textFor(n)}</p><small>{isBackendConfigured ? new Date(n.created_at).toLocaleString() : `${n.time} ago`}</small></div>{n.kind === 'friend_request' && isBackendConfigured && <button className="outline-button" onClick={async () => { try { await social.respondToFriendRequest(n.friendship_id, 'accepted'); toast.success('Friend request accepted!') } catch (e) { toast.error(e.message) } }}>Accept</button>}{!isBackendConfigured && i === 1 && <button className="outline-button" onClick={previewToast}>Accept</button>}{(!isBackendConfigured && !previewRead && i < 2 || isBackendConfigured && !n.read_at) && <span className="unread-dot" />}</article>
  })}</div> : <EmptyState title="All caught up" text="When something happens with your people, you’ll find a little note here." icon={Bell} />}</>
}

function Messages({ session }) {
  const [active, setActive] = useState(guestUser)
  const [message, setMessage] = useState('')
  const [sent, setSent] = useState([])
  const [conversations, setConversations] = useState([])
  const [conversationId, setConversationId] = useState(null)
  const [realMessages, setRealMessages] = useState([])
  const [messageLoading, setMessageLoading] = useState(false)
  const [conversationLoading, setConversationLoading] = useState(isBackendConfigured)
  const location = useLocation()
  useEffect(() => {
    if (isBackendConfigured) return
    const recipientId = new URLSearchParams(location.search).get('to')
    if (recipientId) { setActive(guestUser); setSent([]) }
  }, [location.search])
  useEffect(() => {
    if (!isBackendConfigured) return
    let activeEffect = true
    setConversationLoading(true)
    const load = async () => {
      try {
        const recipientId = new URLSearchParams(location.search).get('to')
        if (recipientId) {
          const peer = await social.getProfileById(recipientId)
          const id = await social.openConversation(recipientId)
          if (activeEffect) { setActive(peer); setConversationId(id); setConversations(current => current.some(c => c.id === id) ? current : [...current, { id, peer }]) }
        } else {
          const list = await social.getConversations()
          if (activeEffect) {
            setConversations(list)
            const first = list.find(c => c.peer)
            if (first) { setConversationId(first.id); setActive(first.peer) }
          }
        }
      } catch (e) { if (activeEffect) toast.error(e.message) }
      finally { if (activeEffect) setConversationLoading(false) }
    }
    load()
    return () => { activeEffect = false }
  }, [location.search])
  useEffect(() => {
    if (!isBackendConfigured) return
    let activeEffect = true
    let unsubscribe
    social.watchAllMessages(async () => {
      try {
        const latest = await social.getConversations()
        if (activeEffect) setConversations(latest)
      } catch (e) { if (activeEffect) toast.error(e.message) }
    }).then(unsub => { unsubscribe = unsub })
    return () => { activeEffect = false; unsubscribe?.() }
  }, [])
  useEffect(() => {
    if (!isBackendConfigured || !conversationId) return
    let activeEffect = true
    let unsubscribe
    setMessageLoading(true)
    social.getMessages(conversationId).then(async messages => {
      if (!activeEffect) return
      setRealMessages(messages)
      const currentConversations = await social.getConversations()
      if (activeEffect) setConversations(currentConversations)
    }).catch(e => { if (activeEffect) toast.error(e.message) }).finally(() => activeEffect && setMessageLoading(false))
    social.watchMessages(conversationId, async () => {
      try {
        const [messages, currentConversations] = await Promise.all([social.getMessages(conversationId), social.getConversations()])
        if (activeEffect) { setRealMessages(messages); setConversations(currentConversations) }
      } catch (e) { if (activeEffect) toast.error(e.message) }
    }).then(unsub => { unsubscribe = unsub })
    return () => { activeEffect = false; unsubscribe?.() }
  }, [conversationId])
  const availablePeople = isBackendConfigured ? conversations.filter(c => c.peer) : []
  const selectChat = item => { setActive(item.peer); setConversationId(isBackendConfigured ? item.id : null); setSent([]) }
  const send = async e => {
    e.preventDefault()
    if (!message.trim()) return
    if (!isBackendConfigured) { setSent([...sent, message]); setMessage(''); ; return }
    if (!conversationId) return toast.error('Choose a conversation first.')
    try {
      await social.sendMessage(conversationId, message.trim())
      setRealMessages(await social.getMessages(conversationId))
      setConversations(await social.getConversations())
      setMessage('')
    }
    catch (err) { toast.error(err.message) }
  }
  if (isBackendConfigured && conversationLoading && !conversationId) return <><PageTitle eyebrow="YOUR CONVERSATIONS" title={<>Little <em>hellos.</em></>} description="Good conversations, with your favorite people." /><div className="loading-state"><span className="loader" /> Gathering your conversations…</div></>
  if (!isBackendConfigured || (isBackendConfigured && !conversations.length && !conversationId)) return <><PageTitle eyebrow="YOUR CONVERSATIONS" title={<>Little <em>hellos.</em></>} description="Good conversations, with your favorite people." /><EmptyState title="Your next conversation starts here" text="Find someone you’d like to get to know and say hello." icon={MessageCircle} action="Explore people" to="/explore" /></>
  return <><PageTitle eyebrow="YOUR CONVERSATIONS" title={<>Little <em>hellos.</em></>} description="Good conversations, with your favorite people." />
    <div className="messages-layout"><div className="conversation-list"><div className="message-search"><Search size={16} /><input placeholder="Find a conversation" /></div>{availablePeople.map(item => <button key={item.id} onClick={() => selectChat(item)} className={`conversation-preview ${active.id === item.peer.id ? 'chosen' : ''}`}><Avatar user={item.peer} size="md" /><span><b>{item.peer.name}</b><small>{item.preview || 'Open your conversation'}</small></span>{item.unread_count > 0 && <i className="unread-count">{item.unread_count}</i>}</button>)}</div>
      <div className="chat-panel"><header><Avatar user={active} size="sm" /><span><b>{active.name}</b><small>{isBackendConfigured ? 'A private conversation' : 'Preview conversation · not saved'}</small></span><button className="icon-button" onClick={() => toast('Conversation details are not available yet.')}><MoreHorizontal size={20} /></button></header><div className="chat-messages">{isBackendConfigured ? messageLoading ? <div className="loading-state"><span className="loader" /> Loading messages…</div> : realMessages.length ? realMessages.map(item => <div className={`chat-bubble ${item.sender_id === session?.user?.id ? 'sent' : 'received'}`} key={item.id}>{item.content}<small>{new Date(item.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}{item.sender_id === session?.user?.id && item.read_at ? ' · Seen' : ''}</small></div>) : <div className="chat-date">Say a kind hello to start the conversation.</div> : <><div className="chat-date">SUNDAY, JUNE 16</div><div className="chat-bubble received">Hey Mira! How have you been? I’ve been meaning to catch up ✨<small>10:14 am</small></div><div className="chat-bubble sent">So good to hear from you! We should grab coffee sometime this week ☕<small>10:22 am · Seen</small></div><div className="chat-bubble received">That sounds lovely! Sunday morning?</div>{sent.map((m, i) => <div className="chat-bubble sent" key={i}>{m}<small>Preview only</small></div>)}</>}</div><form onSubmit={send} className="chat-input"><button type="button" aria-label="Add emoji" onClick={() => setMessage(message + ' ✨')}><Smile size={20} /></button><input value={message} onChange={e => setMessage(e.target.value)} placeholder={`Message ${active.name.split(' ')[0]}…`} /><button className="send-button" aria-label="Send message" disabled={!message.trim()}><Send size={17} /></button></form></div>
    </div>
  </>
}

function InstagramLogin() {
  const navigate = useNavigate()
  const location = useLocation()
  const returnTo = location.state?.from?.pathname || '/feed'
  const [form, setForm] = useState({ username: '', password: '' })
  const [loading, setLoading] = useState(false)
  const submit = async e => {
    e.preventDefault()
    setLoading(true)
    try {
      if (!isBackendConfigured) {
        await signInLocally({ email: form.username, password: form.password })
      } else {
        await social.signIn({ email: form.username, password: form.password })
      }
      toast.success('Welcome back!')
      navigate(returnTo, { replace: true })
    } catch (err) { toast.error(err.message) }
    finally { setLoading(false) }
  }
  return <div className="ig-login-page"><div className="ig-login-card"><div className="ig-logo">FriendZone</div><form onSubmit={submit} className="ig-login-form"><input type="text" placeholder="Phone number, username, or email" value={form.username} onChange={e => setForm({ ...form, username: e.target.value })} required /><input type="password" placeholder="Password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} required /><button className="ig-login-btn" disabled={loading || !form.username || !form.password}>{loading ? 'Logging in…' : 'Log in'}</button></form><div className="ig-divider"><span>OR</span></div><button className="ig-fb-btn" type="button">Log in with Facebook</button><Link to="/forgot-password" className="ig-forgot">Forgot password?</Link></div><div className="ig-signup-card">Don't have an account? <Link to="/signup">Sign up</Link></div></div>
}

function InstagramSignup() {
  const navigate = useNavigate()
  const [form, setForm] = useState({ email: '', password: '', name: '', username: '' })
  const [loading, setLoading] = useState(false)
  const submit = async e => {
    e.preventDefault()
    if (form.password.length < 8) return toast.error('Password needs at least 8 characters.')
    setLoading(true)
    try {
      if (!isBackendConfigured) {
        await signUpLocally({ email: form.email, password: form.password, username: form.username, displayName: form.name })
        toast.success('Account created on this device.')
        navigate('/feed', { replace: true })
      } else {
        await social.signUp({ email: form.email, password: form.password, username: form.username, displayName: form.name })
        toast.success('Check your email to confirm your account.')
        navigate('/login', { replace: true })
      }
    } catch (err) { toast.error(err.message) }
    finally { setLoading(false) }
  }
  return <div className="ig-login-page"><div className="ig-login-card"><div className="ig-logo">FriendZone</div><p className="ig-signup-sub">Sign up to see photos and videos from your friends.</p><button className="ig-fb-btn" type="button">Log in with Facebook</button><div className="ig-divider"><span>OR</span></div><form onSubmit={submit} className="ig-login-form"><input type="email" placeholder="Email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} required /><input type="text" placeholder="Full Name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required /><input type="text" placeholder="Username" value={form.username} onChange={e => setForm({ ...form, username: e.target.value.replace(/[^a-zA-Z0-9_]/g, '') })} required minLength="3" /><input type="password" placeholder="Password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} required minLength="8" /><button className="ig-login-btn" disabled={loading}>{loading ? 'Signing up…' : 'Sign up'}</button></form><p className="ig-terms">By signing up, you agree to our Terms and Privacy Policy.</p></div><div className="ig-signup-card">Have an account? <Link to="/login">Log in</Link></div></div>
}

function AuthPage({ type }) {
  const navigate = useNavigate()
  const location = useLocation()
  const returnTo = location.state?.from?.pathname || '/feed'
  const [form, setForm] = useState({ email: '', password: '', name: '', username: '' })
  const [loading, setLoading] = useState(false)
  const config = {
    login: { title: <>Welcome <em>back.</em></>, sub: 'Your people have been missing you.', button: 'Sign in', link: 'New around here?', linkText: 'Create an account', to: '/signup' },
    signup: { title: <>Your people are <em>here.</em></>, sub: 'Make a little room for more connection.', button: 'Create my account', link: 'Already have a corner?', linkText: 'Sign in', to: '/login' },
    forgot: { title: <>A little <em>reset.</em></>, sub: 'We’ll send a link to help you get back to your people.', button: 'Send reset link', link: 'Remembered it?', linkText: 'Back to sign in', to: '/login' },
    reset: { title: <>New password, <em>fresh start.</em></>, sub: 'Choose a new password to get back to your people.', button: 'Update password', link: 'Found your way here?', linkText: 'Sign in', to: '/login' },
  }[type]
  const submit = async e => {
    e.preventDefault()
    if ((type === 'signup' || type === 'reset') && form.password.length < 8) return toast.error('Password needs at least 8 characters.')
    setLoading(true)
    try {
      if (!isBackendConfigured && type === 'login') {
        await signInLocally(form)
        toast.success('Welcome back!')
        navigate(returnTo, { replace: true })
      } else if (!isBackendConfigured && type === 'signup') {
        await signUpLocally({ email: form.email, password: form.password, username: form.username, displayName: form.name })
        toast.success('Account created on this device.')
        navigate('/feed', { replace: true })
      } else if (!isBackendConfigured && type === 'forgot') {
        toast.error('Password reset is unavailable for local accounts. Sign in on this device or create a new account.')
      } else if (type === 'login') { await social.signIn(form); toast.success('Welcome back!'); navigate(returnTo, { replace: true }) }
      else if (type === 'signup') { await social.signUp({ email: form.email, password: form.password, username: form.username, displayName: form.name }); toast.success('Check your email to confirm your account.') }
      else if (type === 'reset') { await social.updatePassword(form.password); toast.success('Your password has been updated.'); navigate('/login') }
      else { await social.resetPassword(form.email); toast.success('If that email is registered, a reset link is on its way.') }
    } catch (err) { toast.error(err.message) }
    finally { setLoading(false) }
  }
  return <div className="auth-page"><div className="auth-visual"><Brand /><div className="auth-art"><span>✳</span><span>♡</span><span>✿</span><div className="auth-quote">“The best things<br />in life are better<br /><em>shared.”</em></div><p>GOOD PEOPLE. CLOSER.</p></div><small>FriendZone is a little corner for your favorite people.</small></div>
    <div className="auth-form-wrap"><Link to="/" className="auth-back"><ArrowLeft size={17} /> Back home</Link><div className="auth-form"><div className="auth-flower">✿</div><h1>{config.title}</h1><p>{config.sub}</p>{!isBackendConfigured && <div className="auth-preview"><Sparkles size={16} /> {type === 'forgot' ? 'Password reset needs a connected email service.' : 'Local account only: saved on this browser and device, not synced to the cloud.'}</div>}
      <form onSubmit={submit}>
        {type === 'signup' && <><label>Your name<input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required placeholder="Mira Chen" /></label><label>Choose a username<div className="input-prefix"><span>@</span><input value={form.username} onChange={e => setForm({ ...form, username: e.target.value.replace(/[^a-zA-Z0-9_]/g, '') })} required minLength="3" placeholder="yourname" /></div></label></>}
        {type !== 'reset' && <label>Email address<div className="auth-input-icon"><Mail size={17} /><input type="email" autoComplete="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} required placeholder="you@example.com" /></div></label>}
        {type !== 'forgot' && <label>Password<div className="auth-input-icon"><LockKeyhole size={17} /><input type="password" autoComplete={type === 'login' ? 'current-password' : 'new-password'} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} required minLength={type === 'login' ? undefined : 8} placeholder={type === 'login' ? 'Your password' : 'At least 8 characters'} /></div></label>}
        {type === 'login' && <Link className="forgot-link" to="/forgot-password">Forgot password?</Link>}
        <button className="primary-button auth-submit" disabled={loading}>{loading ? 'One moment…' : config.button}<ArrowRight size={17} /></button>
      </form><div className="auth-switch">{config.link} <Link to={config.to}>{config.linkText}</Link></div><div className="auth-legal">By continuing, you agree to our <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy Policy</Link>.</div>
    </div></div>
  </div>
}

function EditProfile({ session, user }) {
  const [name, setName] = useState(session?.user?.user_metadata?.display_name || (isBackendConfigured ? '' : 'Mira Chen'))
  const [bio, setBio] = useState(isBackendConfigured ? '' : 'Collecting little joys, one coffee at a time ☕️')
  const [locationName, setLocationName] = useState(isBackendConfigured ? '' : 'Brooklyn, NY')
  const [username, setUsername] = useState(session?.user?.user_metadata?.username || (isBackendConfigured ? '' : 'miramakes'))
  const [avatarFile, setAvatarFile] = useState(null)
  const [coverFile, setCoverFile] = useState(null)
  const [avatarPreview, setAvatarPreview] = useState(user?.avatar_url || '')
  const [coverPreview, setCoverPreview] = useState(user?.cover_url || '')
  const [saving, setSaving] = useState(false)
  const navigate = useNavigate()
  useEffect(() => () => {
    if (avatarPreview.startsWith('blob:')) URL.revokeObjectURL(avatarPreview)
    if (coverPreview.startsWith('blob:')) URL.revokeObjectURL(coverPreview)
  }, [avatarPreview, coverPreview])
  useEffect(() => {
    if (!isBackendConfigured || !session?.user?.id) return
    let active = true
    const request = session.user.user_metadata?.username
      ? social.getProfile(session.user.user_metadata.username)
      : social.getProfileById(session.user.id)
    request.then(profile => {
      if (!active || !profile) return
      setName(profile.name); setBio(profile.bio || ''); setLocationName(profile.location || '')
      setUsername(profile.handle || profile.username || '')
      setAvatarPreview(profile.avatar_url || '')
      setCoverPreview(profile.cover_url || '')
    }).catch(() => { if (active) toast.error('Could not load your profile.') })
    return () => { active = false }
  }, [session])
  const selectImage = (event, kind) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return toast.error('Choose a JPG, PNG, or WebP image.')
    if (file.size > 5 * 1024 * 1024) return toast.error('Profile images need to be smaller than 5 MB.')
    const preview = URL.createObjectURL(file)
    if (kind === 'avatar') { setAvatarFile(file); setAvatarPreview(preview) }
    else { setCoverFile(file); setCoverPreview(preview) }
  }
  const submit = async e => {
    e.preventDefault()
    setSaving(true)
    try {
      if (isBackendConfigured) {
        await social.updateProfile(
          { display_name: name, bio, location: locationName },
          { ...(avatarFile ? { avatar_url: avatarFile } : {}), ...(coverFile ? { cover_url: coverFile } : {}) },
        )
        window.dispatchEvent(new Event('friendzone:profile-updated'))
      }
      if (isBackendConfigured) toast.success('Your profile was updated!')
      else 
      navigate(`/profile/${username || user?.handle || 'miramakes'}`)
    } catch (err) { toast.error(err.message) }
    finally { setSaving(false) }
  }
  return <><PageTitle eyebrow="MAKE IT YOU" title={<>Edit your <em>profile.</em></>} description="Let your people know the little things about you." /><form className="edit-form" onSubmit={submit}>
    <div className="edit-avatar"><Avatar user={{ ...(user || person('mira')), avatar_url: avatarPreview }} size="xl" /><label className="outline-button image-picker"><Camera size={15} /> Change photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => selectImage(e, 'avatar')} hidden /></label></div>
    <label>Name<input value={name} onChange={e => setName(e.target.value)} required maxLength="60" /></label>
    <label>Username<div className="input-prefix"><span>@</span><input value={username} disabled /></div></label>
    <label>Bio<textarea value={bio} onChange={e => setBio(e.target.value)} rows="3" maxLength="160" placeholder="A little about you…" /><small className="field-note">{bio.length}/160</small></label>
    <label>Location<input value={locationName} onChange={e => setLocationName(e.target.value)} maxLength="80" /></label>
    <div className="cover-editor"><div><b>Cover photo</b><small>JPG, PNG, or WebP · up to 5 MB</small></div><label className="outline-button image-picker"><Camera size={15} /> {coverPreview ? 'Change cover' : 'Add cover'}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => selectImage(e, 'cover')} hidden /></label>{coverPreview && <img src={coverPreview} alt="Cover photo preview" />}</div>
    <small className="field-note">Profile image uploads are saved to your connected Supabase project. Preview mode does not save changes.</small>
    <div className="form-actions"><Link className="outline-button" to={`/profile/${username || user?.handle || 'miramakes'}`}>Cancel</Link><button className="primary-button" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}<Check size={16} /></button></div></form></>
}

function CreatePost({ setPosts, user }) {
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [file, setFile] = useState(null)
  const [imagePreview, setImagePreview] = useState('')
  const [loading, setLoading] = useState(false)
  const onFile = e => {
    const f = e.target.files?.[0]
    if (!f) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) return toast.error('Choose a JPG, PNG, or WebP image.')
    if (f.size > 5 * 1024 * 1024) return toast.error('Images need to be smaller than 5 MB.')
    setFile(f); setImagePreview(URL.createObjectURL(f))
  }
  const submit = async e => {
    e.preventDefault()
    if (!text.trim() && !file) return toast.error('Add a thought or a photo before sharing.')
    setLoading(true)
    try {
      const localPost = { id: `new-${Date.now()}`, user, time: 'just now', text, likes: 0, comments: 0, ...(imagePreview ? { image_url: imagePreview } : {}) }
      const createdPost = isBackendConfigured ? await social.createPost({ content: text, image: file }) : localPost
      setPosts(current => [createdPost, ...current])
      toast(isBackendConfigured ? 'Your moment is out there!' : 'Posted in this preview only · it won’t be saved.', { icon: '✨' })
      navigate('/feed')
    } catch (err) { toast.error(err.message); setLoading(false) }
  }
  return <><PageTitle eyebrow="A MOMENT OF YOURS" title={<>Share a little <em>something.</em></>} description="The small moments are the ones that bring us closer." /><form onSubmit={submit} className="create-card"><div className="create-author"><Avatar user={user} size="md" /><span><b>{user.name}</b><small>Sharing with friends <ChevronDown size={13} /></small></span></div><textarea className="create-text" value={text} onChange={e => setText(e.target.value)} placeholder="What’s making you smile today?" rows="5" maxLength="1000" aria-label="Post text" /><div className="create-tools"><label className="outline-button upload-label"><Image size={17} /> Add a photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={onFile} hidden /></label><small>JPG, PNG or WebP · up to 5 MB</small></div>{imagePreview && <div className="image-preview"><img src={imagePreview} alt="Your selected post" /><button type="button" aria-label="Remove photo" onClick={() => { setFile(null); setImagePreview('') }}><X size={16} /></button></div>}<div className="create-bottom"><span>{text.length}/1000</span><button className="primary-button" disabled={loading || (!text.trim() && !file)}>{loading ? 'Sharing…' : 'Share moment'}<ArrowRight size={16} /></button></div></form></>
}

function Saved({ savedPosts, savedIds, onSave, user }) { return <><PageTitle eyebrow="KEEP THE GOOD ONES" title={<>Saved <em>moments.</em></>} description="The posts you wanted to come back to." />{savedPosts.length ? savedPosts.map(post => <PostCard key={post.id} post={post} user={user} savedIds={savedIds} onSave={onSave} />) : <EmptyState title="A little something for later" text="Save a post you love and it’ll be waiting for you here." icon={Bookmark} action="Explore moments" to="/feed" />}</> }

function SettingsPage({ session, darkMode, setDarkMode }) {
  const [emailUpdates, setEmailUpdates] = useState(true)
  const [privateProfile, setPrivateProfile] = useState(false)
  useEffect(() => {
    if (!isBackendConfigured || !session) return
    let active = true
    social.getSettings().then(settings => {
      if (active) { setPrivateProfile(settings.private_profile); setEmailUpdates(settings.email_updates) }
    }).catch(e => { if (active) toast.error(e.message) })
    return () => { active = false }
  }, [session])
  const changePreference = async (key, value, setter) => {
    setter(value)
    if (!isBackendConfigured) { ; return }
    try { await social.updateSettings({ [key]: value }); toast.success('Your preference was saved.') }
    catch (e) { setter(!value); toast.error(e.message) }
  }
  return <><PageTitle eyebrow="YOUR SPACE, YOUR WAY" title={<>Your <em>settings.</em></>} description="Make FriendZone feel a little more like you." /><div className="settings-card">    <div className="settings-group"><h3>Account</h3><Link to="/edit-profile" className="setting-row"><span><b>Edit profile</b><small>Your name, bio, and photo</small></span><ArrowRight size={17} /></Link><button className="setting-row" onClick={() => toast('Email changes are available with a connected account.')}><span><b>Email address</b><small>{session?.user?.email || 'mira@example.com'}</small></span><ArrowRight size={17} /></button></div><div className="settings-group"><h3>Privacy & notifications</h3><Toggle label="Private profile" text="Only friends can see your moments" value={privateProfile} onChange={value => changePreference('private_profile', value, setPrivateProfile)} /><Toggle label="Email updates" text="Get a little roundup of your week" value={emailUpdates} onChange={value => changePreference('email_updates', value, setEmailUpdates)} />
<Toggle label="Dark mode" text="Switch to a darker look" value={darkMode} onChange={setDarkMode} /></div><div className="settings-group"><h3>Your community</h3><Link to="/privacy" className="setting-row"><span><b>Privacy & safety</b><small>Manage your personal information</small></span><ArrowRight size={17} /></Link><Link to="/saved" className="setting-row"><span><b>Your saved moments</b><small>Things you want to remember</small></span><ArrowRight size={17} /></Link></div><div className="settings-group"><h3>Connection</h3><div className="backend-card"><div><span className={`status-dot ${isBackendConfigured ? 'online' : ''}`} /><b>{isBackendConfigured ? 'Supabase is connected' : 'Preview mode'}</b></div><p>{isBackendConfigured ? 'Your social actions can connect to your account.' : 'Your local sign-in stays on this browser. Connect Supabase for cloud-saved posts, friends, and messages.'}</p><Link to="/#setup" onClick={e => { e.preventDefault(); toast('See README.md for the Supabase setup steps.') }}>How to connect <ArrowRight size={14} /></Link></div></div><button className="signout-button" onClick={async () => {
    if (!isBackendConfigured) {
      if (session) { signOutLocally(); toast.success('You’re signed out on this device.') }
      else toast('You’re browsing the preview without an account.')
      return
    }
    try { await social.signOut(); toast.success('You’re all signed out.') } catch (e) { toast.error(e.message) }
  }}><LogOut size={17} /> Sign out</button></div></>
}

function Toggle({ label, text, value, onChange }) {
  return <button className="setting-row" aria-pressed={value} onClick={() => onChange(!value)}><span><b>{label}</b><small>{text}</small></span><span className={`toggle ${value ? 'on' : ''}`}><i /></span></button>
}

function Privacy() { return <><PageTitle eyebrow="YOUR TRUST MATTERS" title={<>Privacy & <em>safety.</em></>} description="You’re in charge of who gets a little closer." /><section className="privacy-card"><div className="privacy-icon"><Shield size={23} /></div><h2>A kinder corner starts with feeling safe.</h2><p>{isBackendConfigured ? 'Your account and shared content are stored in the Supabase project configured for this app. The project owner controls its deployment and data policies.' : 'You’re looking at a preview: sample people and posts are not accounts, and preview interactions are not saved or sent to a service.'}</p><div className="privacy-items">{[['Your moments', 'Profile visibility settings control access to posts and stories in the connected service.'], ['Your circle', 'Friend requests are only completed when the recipient accepts.'], ['Your information', 'When configured, account data is handled by the Supabase project you choose.']].map(([a, b]) => <div key={a}><span><Check size={16} /></span><p><b>{a}</b><small>{b}</small></p></div>)}</div><Link className="primary-button" to="/settings">Manage privacy settings <ArrowRight size={15} /></Link></section></> }

function SearchPage() {
  const query = new URLSearchParams(useLocation().search).get('q') || ''
  const [value, setValue] = useState(query)
  const [profiles, setProfiles] = useState([])
  const [searchLoading, setSearchLoading] = useState(isBackendConfigured)
  useEffect(() => setValue(query), [query])
  useEffect(() => {
    if (!isBackendConfigured) return
    let active = true
    const timer = setTimeout(() => {
      setSearchLoading(true)
      social.searchProfiles(value).then(data => { if (active) setProfiles(data) }).catch(e => { if (active) { setProfiles([]); toast.error(e.message) } }).finally(() => active && setSearchLoading(false))
    }, 180)
    return () => { active = false; clearTimeout(timer) }
  }, [value])
  const results = isBackendConfigured ? profiles : []
  return <><PageTitle eyebrow="THE COMMUNITY" title={<>A few people to <em>meet.</em></>} description="Find a familiar face, or discover a new one." /><div className="search-field"><Search size={18} /><input autoFocus value={value} onChange={e => setValue(e.target.value)} placeholder="Search by name or username…" /></div><div className="section-heading explore-section-heading"><div><h2>{value ? `Results for “${value}”` : 'Meet your community'}</h2><p>{results.length} lovely people</p></div></div>{searchLoading ? <div className="loading-state"><span className="loader" /> Finding your people…</div> : results.length ? <div className="people-list">{results.map((p, i) => <PersonRow key={p.id} user={p} note={i === 0 ? '3 mutual friends' : 'Someone you might like to know'} />)}</div> : <EmptyState title="No one by that name yet" text="Try a different spelling or explore your community." action="Explore people" />}</>
}

function NotFound() { return <div className="not-found"><span>404 · WHOOPS</span><h1>This little corner<br />isn’t here <em>yet.</em></h1><p>It might have wandered off. Let’s get you back to your people.</p><Link to="/feed" className="primary-button"><ArrowLeft size={16} /> Back to your feed</Link></div> }

function Terms() {
  return <><PageTitle eyebrow="THE FRIENDZONE WAY" title={<>A few shared <em>ground rules.</em></>} description="The short version of how we hope this community feels." /><section className="privacy-card"><h2>Be kind. Be yourself. Keep people safe.</h2><p>FriendZone is designed for respectful connection. Don’t use it to harass, impersonate, threaten, or share someone else’s private information or images without permission.</p><div className="privacy-items">{[['Your account', 'Keep your sign-in details secure and use accurate account information.'], ['What you share', 'You are responsible for the content you post and the rights to share it.'], ['Your choices', 'You can manage privacy preferences and stop using the service at any time.']].map(([title, text]) => <div key={title}><span><Check size={16} /></span><p><b>{title}</b><small>{text}</small></p></div>)}</div><p>FriendZone is an early product. Features and availability may change as the service develops. Please contact the service owner for support or legal questions.</p><Link className="primary-button" to="/privacy">Read our privacy overview <ArrowRight size={15} /></Link></section></>
}

function HomeLanding() {
  return <div className="landing"><nav><Brand /><div><Link to="/login">Sign in</Link><Link to="/signup" className="primary-button">Sign up</Link></div></nav><section className="landing-hero"><div className="landing-copy"><h1>FriendZone</h1><p>Share moments with your people.</p><div className="hero-actions"><Link to="/signup" className="primary-button">Create account</Link><Link to="/login" className="secondary-link">Log in</Link></div></div></section></div>
}

function App() {
  const [posts, setPosts] = useState(() => {
    if (isBackendConfigured) return []
    try { return JSON.parse(localStorage.getItem('friendzone.posts') || '[]') } catch { return [] }
  })
  useEffect(() => { if (!isBackendConfigured) localStorage.setItem('friendzone.posts', JSON.stringify(posts)) }, [posts])
  const [savedPosts, setSavedPosts] = useState([])
  const [loading, setLoading] = useState(false)
  const [session, setSession] = useState(() => isBackendConfigured ? null : getLocalSession())
  const [authLoading, setAuthLoading] = useState(isBackendConfigured)
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('theme') === 'dark')
  useEffect(() => { document.documentElement.classList.toggle('dark', darkMode); localStorage.setItem('theme', darkMode ? 'dark' : 'light') }, [darkMode])
  const [profileData, setProfileData] = useState(null)
  useEffect(() => {
    if (!isBackendConfigured || !session?.user?.id) { setProfileData(null); return }
    let active = true
    const refreshProfile = () => social.getProfileById(session.user.id)
      .then(profile => { if (active) setProfileData(profile) })
      .catch(e => { if (active) toast.error(e.message) })
    refreshProfile()
    window.addEventListener('friendzone:profile-updated', refreshProfile)
    return () => {
      active = false
      window.removeEventListener('friendzone:profile-updated', refreshProfile)
    }
  }, [session?.user?.id])
  const currentUser = session ? {
    ...profileData,
    id: session.user.id,
    handle: profileData?.handle || session.user.user_metadata?.username || session.user.email?.split('@')[0] || 'friend',
    name: profileData?.name || session.user.user_metadata?.display_name || session.user.email || 'Your profile',
    bio: '',
    location: '',
    color: 'lilac',
    emoji: '👋',
  } : person('mira')
  useEffect(() => {
    if (!isBackendConfigured) {
      const unsubscribe = onLocalAuthChange(() => setSession(getLocalSession()))
      return unsubscribe
    }
    let active = true
    social.getSession().then(value => { if (active) setSession(value) }).catch(() => { if (active) toast.error('Could not check your session.') }).finally(() => { if (active) setAuthLoading(false) })
    const unsubscribe = social.onAuthStateChange(value => { if (active) setSession(value) })
    return () => { active = false; unsubscribe() }
  }, [])
  useEffect(() => {
    if (!isBackendConfigured) return
    let active = true
    if (!session) { setPosts([]); setLoading(false); return () => { active = false } }
    setLoading(true)
    social.getPosts().then(data => { if (active) setPosts(data || []) }).catch(() => { if (active) { setPosts([]); toast.error('Could not load your feed. Please refresh in a moment.') } }).finally(() => active && setLoading(false))
    return () => { active = false }
  }, [session])
  useEffect(() => {
    if (!isBackendConfigured || !session) return
    let active = true
    social.getSavedPosts().then(data => { if (active) setSavedPosts(data) }).catch(e => { if (active) toast.error(e.message) })
    return () => { active = false }
  }, [session])
  const savedIds = savedPosts.map(post => post.id)
  const onSave = (post, save) => setSavedPosts(current => save
    ? current.some(item => item.id === post.id) ? current : [post, ...current]
    : current.filter(item => item.id !== post.id))
  return <>
    <Toaster position="top-center" toastOptions={{ duration: 3000, style: { background: '#31243c', color: '#fff', borderRadius: '12px', fontFamily: 'DM Sans' } }} />
    <Routes>
      <Route path="/" element={<HomeLanding />} />
<Route path="/login" element={<AuthPage type="login" />} />
<Route path="/signup" element={<AuthPage type="signup" />} />
      <Route path="/forgot-password" element={<AuthPage type="forgot" />} />
      <Route path="/reset-password" element={<AuthPage type="reset" />} />
      <Route path="/feed" element={<AppPage authLoading={authLoading} session={session} user={currentUser}>{loading ? <div className="loading-state"><span className="loader" /> Gathering your people…</div> : <Feed posts={posts} setPosts={setPosts} user={currentUser} savedIds={savedIds} onSave={onSave} />}</AppPage>} />
      <Route path="/explore" element={<AppPage authLoading={authLoading} session={session} user={currentUser}><Explore /></AppPage>} />
      <Route path="/search" element={<AppPage authLoading={authLoading} session={session} user={currentUser}><SearchPage /></AppPage>} />
      <Route path="/profile/:handle" element={<AppPage authLoading={authLoading} session={session} user={currentUser}><ProfilePage posts={posts} session={session} savedIds={savedIds} onSave={onSave} user={currentUser} /></AppPage>} />
      <Route path="/edit-profile" element={<AppPage authLoading={authLoading} session={session} user={currentUser}><EditProfile session={session} user={currentUser} /></AppPage>} />
      <Route path="/friends" element={<AppPage authLoading={authLoading} session={session} user={currentUser}><GenericPeoplePage type="friends" /></AppPage>} />
      <Route path="/requests" element={<AppPage authLoading={authLoading} session={session} user={currentUser}><GenericPeoplePage type="requests" /></AppPage>} />
      <Route path="/following" element={<AppPage authLoading={authLoading} session={session} user={currentUser}><GenericPeoplePage type="following" /></AppPage>} />
      <Route path="/notifications" element={<AppPage authLoading={authLoading} session={session} user={currentUser}><Notifications /></AppPage>} />
      <Route path="/messages" element={<AppPage authLoading={authLoading} session={session} user={currentUser}><Messages session={session} /></AppPage>} />
      <Route path="/create" element={<AppPage authLoading={authLoading} session={session} user={currentUser}><CreatePost setPosts={setPosts} user={currentUser} /></AppPage>} />
      <Route path="/saved" element={<AppPage authLoading={authLoading} session={session} user={currentUser}><Saved savedPosts={savedPosts} savedIds={savedIds} onSave={onSave} user={currentUser} /></AppPage>} />
      <Route path="/settings" element={<AppPage authLoading={authLoading} session={session} user={currentUser}><SettingsPage session={session} darkMode={darkMode} setDarkMode={setDarkMode} /></AppPage>} />
      <Route path="/privacy" element={<AppPage authLoading={authLoading} session={session} user={currentUser}><Privacy /></AppPage>} />
      <Route path="/terms" element={<AppPage authLoading={authLoading} session={session} user={currentUser}><Terms /></AppPage>} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  </>
}

export default App
