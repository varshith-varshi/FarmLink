"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChartNoAxesCombined } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ensureDemoListingsSeeded, readDemoStore, subscribeDemoStore } from "@/lib/demo-store";

type IconName = "grid" | "leaf" | "box" | "users" | "truck" | "bell" | "settings" | "search" | "plus" | "arrow" | "chevron" | "check" | "map" | "file" | "chart";
type DashboardData = {
  profile?: { full_name?: string; business_name?: string | null; role?: string; location?: string } | null;
  listings: Array<{ id: string; crop: string; variety: string | null; quality_grade?: string | null; location: string; quantity: number; unit: string; price_per_unit: number; status: string; updated_at: string; created_at?: string }>;
  metrics: { activeListings?: number; availableQuantity?: number; incomingEnquiries?: number; pendingOrders?: number; openRequirements?: number; pendingQuotations?: number; activeOrders?: number };
  activities: Array<{ type: string; title: string; body: string; created_at: string }>;
  orders?: Array<{ id: string; status: string; total_amount: number; delivery_location: string; updated_at: string }>;
  errors?: Record<string, string>;
};
type Notification = { id: string; title: string; body: string; read_at: string | null; created_at: string; quotation_id: string | null };

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  if (name === "chart") return <ChartNoAxesCombined width={size} height={size} strokeWidth={1.8}/>;
  const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const paths: Record<Exclude<IconName, "chart">, React.ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    leaf: <><path d="M20.8 3.2C12.1 3.1 5.4 6.2 4.2 12c-.8 3.7 2.7 6.6 6.3 5.9C16.2 16.7 19.7 10.6 20.8 3.2Z"/><path d="M3 21c4.1-5.8 8.1-8.6 13.2-11.5"/></>,
    box: <><path d="m21 8-9 5-9-5 9-5 9 5Z"/><path d="M3 8v8l9 5 9-5V8M12 13v8"/></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
    truck: <><path d="M3 6h11v11H3zM14 10h4l3 3v4h-7z"/><circle cx="7" cy="19" r="2"/><circle cx="18" cy="19" r="2"/></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-1.7 1.7-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.03 1.56V20h-2.4v-.2a1.7 1.7 0 0 0-1.03-1.56 1.7 1.7 0 0 0-1.88.34l-.06.06-1.7-1.7.06-.06A1.7 1.7 0 0 0 8.4 15a1.7 1.7 0 0 0-1.56-1.03H6v-2.4h.2A1.7 1.7 0 0 0 7.76 10a1.7 1.7 0 0 0-.34-1.88l-.06-.06 1.7-1.7.06.06A1.7 1.7 0 0 0 11 6.1a1.7 1.7 0 0 0 1.03-1.56V4h2.4v.2A1.7 1.7 0 0 0 15.46 5.76a1.7 1.7 0 0 0 1.88-.34l.06-.06 1.7 1.7-.06.06A1.7 1.7 0 0 0 18.7 9a1.7 1.7 0 0 0 1.56 1.03h.2v2.4h-.2A1.7 1.7 0 0 0 19.4 15Z"/></>,
    search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>, plus: <><path d="M12 5v14M5 12h14"/></>, arrow: <><path d="M5 12h14M13 6l6 6-6 6"/></>, chevron: <path d="m6 9 6 6 6-6"/>, check: <path d="m5 12 4 4L19 6"/>, map: <><path d="m9 18-6 3V6l6-3 6 3 6-3v15l-6 3-6-3Z"/><path d="M9 3v15M15 6v15"/></>, file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></>,
  };
  return <svg {...common}>{paths[name]}</svg>;
}

export function FarmLinkWorkspace({ demoRole }: { demoRole: "farmer" | "buyer" }) {
  const [active, setActive] = useState("Overview"); const [query, setQuery] = useState(""); const [toast, setToast] = useState("");
  const [profile, setProfile] = useState<{ full_name?: string; business_name?: string | null; role?: string; location?: string } | null>(null);
  const [workspaceState, setWorkspaceState] = useState<"loading" | "ready" | "signed_out" | "missing_profile" | "error">("loading");
  const [workspaceMessage, setWorkspaceMessage] = useState("");
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [dashboardError, setDashboardError] = useState("");
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true") {
      ensureDemoListingsSeeded();
      const refreshDemoWorkspace = () => {
        const store = readDemoStore();
        const currentProfile = {
          full_name: demoRole === "buyer" ? "Demo Buyer" : "Demo Farmer",
          business_name: demoRole === "buyer" ? "FarmLink Demo Buyers" : "FarmLink Demo Farm",
          role: demoRole,
          location: "Local demo workspace",
        };
        const selectedListings = (demoRole === "farmer"
          ? store.listings
          : store.listings.filter((item) => item.status === "active")
        ).map((item) => ({
          id: item.id,
          crop: item.crop,
          variety: item.variety || null,
          quality_grade: item.grade || null,
          location: item.location,
          quantity: item.quantity,
          unit: item.unit,
          price_per_unit: item.pricePerUnit,
          status: item.status,
          created_at: item.createdAt,
          updated_at: item.updatedAt,
        }));
        const activeListings = store.listings.filter((item) => item.status === "active");
        const quantityInKg = (item: typeof store.listings[number]) => {
          const factor = item.unit.toLowerCase().startsWith("quint") ? 100
            : ["mt", "tonne", "tonnes"].includes(item.unit.toLowerCase()) ? 1000 : 1;
          return item.quantity * factor;
        };
        const activities = store.quotes.slice(0, 6).map((quote) => ({
          type: "quotation",
          title: demoRole === "farmer" ? "Buyer quotation received" : "Quotation sent",
          body: demoRole === "farmer"
            ? `${quote.buyerName} requested ${quote.crop}.`
            : `Your request for ${quote.crop} is ${quote.status}.`,
          created_at: quote.createdAt,
        }));
        const demoDashboard: DashboardData = {
          profile: currentProfile,
          listings: selectedListings,
          metrics: demoRole === "farmer" ? {
            activeListings: activeListings.length,
            availableQuantity: activeListings.reduce((sum, item) => sum + quantityInKg(item), 0) / 1000,
            incomingEnquiries: store.quotes.filter((item) => item.status === "pending").length,
            pendingOrders: store.orders.filter((item) => ["confirmed", "in_transit", "ready_for_pickup"].includes(item.status)).length,
          } : {
            activeListings: activeListings.length,
            openRequirements: 0,
            pendingQuotations: store.quotes.length,
            activeOrders: store.orders.filter((item) => ["confirmed", "in_transit", "ready_for_pickup"].includes(item.status)).length,
          },
          activities,
          orders: store.orders.map((item) => ({
            id: item.id,
            status: item.status,
            total_amount: item.totalAmount,
            delivery_location: item.deliveryLocation,
            updated_at: item.createdAt,
          })),
          errors: {},
        };
        setProfile(currentProfile);
        setDashboard(demoDashboard);
        setDashboardError("");
        setWorkspaceState("ready");
      };
      refreshDemoWorkspace();
      return subscribeDemoStore(refreshDemoWorkspace);
    }
    let mounted = true;
    let authCheckPending = false;
    let supabase: ReturnType<typeof createClient> | null = null;
    async function loadWorkspace() {
      try {
        supabase = createClient();
        authCheckPending = true;
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        authCheckPending = false;
        if (!mounted) return;
        // Supabase returns AuthSessionMissingError when this browser has no login session.
        // That is a normal signed-out state, not a workspace failure.
        if (authError) {
          const message = String(authError.message ?? authError).toLowerCase();
          const staleSession =
            message.includes("auth session missing") ||
            message.includes("session missing") ||
            message.includes("session not found") ||
            message.includes("invalid refresh token") ||
            message.includes("refresh token not found") ||
            message.includes("jwt expired") ||
            message.includes("invalid jwt") ||
            message.includes("invalid token");
          if (staleSession) {
            try { await supabase.auth.signOut({ scope: "local" }); } catch { /* Clear any unusable local session best-effort. */ }
            if (mounted) setWorkspaceState("signed_out");
            return;
          }
          throw authError;
        }
        if (!user) {
          setWorkspaceState("signed_out");
          return;
        }

        const { data: nextProfile, error: profileError } = await supabase
          .from("profiles")
          .select("full_name,role,city,district,state")
          .eq("id", user.id)
          .maybeSingle();
        if (profileError) throw profileError;
        if (!mounted) return;
        if (!nextProfile) {
          setWorkspaceState("missing_profile");
          return;
        }

        let businessName: string | null = null;
        if (nextProfile.role === "buyer") {
          const { data: buyerProfile, error: buyerProfileError } = await supabase
            .from("buyer_profiles")
            .select("business_name")
            .eq("user_id", user.id)
            .maybeSingle();
          if (buyerProfileError) console.warn("Buyer business profile unavailable", buyerProfileError.message);
          businessName = buyerProfile?.business_name ?? null;
        } else if (nextProfile.role === "farmer") {
          const { data: farmerProfile, error: farmerProfileError } = await supabase
            .from("farmer_profiles")
            .select("farm_name")
            .eq("user_id", user.id)
            .maybeSingle();
          if (farmerProfileError) console.warn("Farmer farm profile unavailable", farmerProfileError.message);
          businessName = farmerProfile?.farm_name ?? null;
        }
        const workspaceProfile = {
          ...nextProfile,
          business_name: businessName,
          location: [nextProfile.city, nextProfile.district, nextProfile.state].filter(Boolean).join(", "),
        };
        if (!mounted) return;
        setProfile(workspaceProfile);
        setWorkspaceState("ready");
        const endpoint = nextProfile.role === "buyer"
          ? "/api/buyer/dashboard"
          : nextProfile.role === "farmer"
            ? "/api/farmer/dashboard"
            : null;
        if (!endpoint) return;

        setDashboardError("");
        fetch(endpoint)
          .then(async (response) => {
            const body = await response.json();
            if (!mounted) return;
            if (response.ok) {
              setDashboard(body);
              if (body.profile) setProfile(body.profile);
            } else {
              setDashboardError(body.error ?? "Unable to load your dashboard.");
            }
          })
          .catch(() => {
            if (mounted) setDashboardError("Unable to reach the dashboard service. Please try again.");
          });
      } catch (caught) {
        if (!mounted) return;
        if (authCheckPending) {
          // A rejected browser session must not trap the user on the workspace screen.
          try { await supabase?.auth.signOut({ scope: "local" }); } catch { /* Ignore stale local-session cleanup failures. */ }
          if (mounted) setWorkspaceState("signed_out");
          return;
        }
        const details =
          caught && typeof caught === "object" && "message" in caught
            ? String((caught as { message?: unknown }).message)
            : String(caught);
        setWorkspaceMessage(details || "FarmLink could not load your workspace. Please try again.");
        setWorkspaceState("error");
      }
    }

    void loadWorkspace();
    return () => { mounted = false; };
  }, [demoRole]);
  useEffect(() => {
    if (workspaceState !== "signed_out") return;
    window.location.replace("/auth/login?next=/");
  }, [workspaceState]);
  const profileRole = profile?.role;
  useEffect(() => { if (!["buyer", "farmer"].includes(profileRole ?? "")) return; fetch("/api/notifications").then(async (response) => { if (!response.ok) return; const body = await response.json() as { notifications?: Notification[] }; setNotifications(body.notifications ?? []); }).catch(() => undefined); }, [profileRole]);
  const filtered = useMemo(() => (dashboard?.listings ?? []).filter((item) => `${item.crop} ${item.location}`.toLowerCase().includes(query.toLowerCase())), [dashboard, query]);
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 2800); };
  const displayName = profile?.full_name?.split(" ")[0] ?? "there";
  const accountLabel = profile?.role === "buyer" ? "Bulk Buyer" : profile?.role === "logistics" ? "Logistics Provider" : "Farmer / FPO";
  if (workspaceState === "loading") {
    return <main className="management-page"><div className="empty-management">Checking your FarmLink session…</div></main>;
  }
  if (workspaceState === "signed_out") {
    return <main className="management-page"><section className="empty-management" style={{ maxWidth: 520, margin: "12vh auto", padding: 32, background: "#fff", border: "1px solid #e6ebe6", borderRadius: 12, textAlign: "center" }}>
      <h1 style={{ fontSize: 24, marginBottom: 10 }}>You&apos;re not signed in</h1>
      <p style={{ color: "#718077", marginBottom: 22 }}>Sign in to open your farmer or buyer workspace. If you just confirmed your email, use the same address in your browser that you used when registering.</p>
      <a className="primary-button" href="/auth/login" style={{ justifyContent: "center" }}>Go to sign in</a>
      <p style={{ marginTop: 16, fontSize: 12 }}><a href="/auth/register" style={{ color: "#337c4c" }}>Create an account</a></p>
    </section></main>;
  }
  if (workspaceState === "missing_profile") {
    return <main className="management-page"><section className="empty-management" style={{ maxWidth: 560, margin: "12vh auto", padding: 32, background: "#fff", border: "1px solid #e6ebe6", borderRadius: 12, textAlign: "center" }}>
      <h1 style={{ fontSize: 24, marginBottom: 10 }}>Workspace setup is incomplete</h1>
      <p style={{ color: "#718077", marginBottom: 22 }}>Your account is signed in, but its FarmLink profile has not been created. Sign out and contact the project administrator to complete account setup.</p>
      <a className="primary-button" href="/auth/logout" style={{ justifyContent: "center" }}>Sign out</a>
    </section></main>;
  }
  if (workspaceState === "error") {
    return <main className="management-page"><section className="empty-management" style={{ maxWidth: 560, margin: "12vh auto", padding: 32, background: "#fff", border: "1px solid #e6ebe6", borderRadius: 12, textAlign: "center" }}>
      <h1 style={{ fontSize: 24, marginBottom: 10 }}>We couldn&apos;t load your workspace</h1>
      <p style={{ color: "#718077", marginBottom: 22 }}>{workspaceMessage}</p>
      <button className="primary-button" onClick={() => window.location.reload()} style={{ justifyContent: "center", margin: "0 auto" }}>Try again</button>
      <p style={{ marginTop: 16, fontSize: 12 }}><a href="/auth/login" style={{ color: "#337c4c" }}>Back to sign in</a></p>
    </section></main>;
  }
  if (!profile) return <main className="management-page"><div className="empty-management">Your workspace profile could not be loaded.</div></main>;
  if (profile.role === "buyer") return <BuyerDashboard profile={profile} dashboard={dashboard} error={dashboardError}/>;
  const canAccessListings = profile.role === "farmer";
  const nav = [{ label: "Overview", icon: "grid" as IconName }, ...(canAccessListings ? [{ label: "My Listings", icon: "leaf" as IconName, count: String(dashboard?.metrics.activeListings ?? 0), href: "/listings" }, { label: "Quotations", icon: "file" as IconName, href: "/quotations" }, { label: "AI Insights", icon: "file" as IconName, href: "/insights" }, { label: "AI Price Advisor", icon: "chart" as IconName, href: "/price-advisor" }] : []), { label: "Orders", icon: "box" as IconName, count: String(dashboard?.metrics.pendingOrders ?? 0) }, { label: "Connections", icon: "users" as IconName }, { label: "Logistics", icon: "truck" as IconName }];
  return <div className="app-shell">
    <aside className="sidebar"><div className="brand"><div className="brand-mark"><Icon name="leaf" size={19}/></div><span>farmlink</span></div><div className="workspace-label">WORKSPACE</div><nav>{nav.map((item) => item.href ? <a key={item.label} href={item.href} className={`nav-item ${active === item.label ? "active" : ""}`}><Icon name={item.icon}/><span>{item.label}</span>{item.count && <small>{item.count}</small>}</a> : <button key={item.label} className={`nav-item ${active === item.label ? "active" : ""}`} onClick={() => setActive(item.label)}><Icon name={item.icon}/><span>{item.label}</span>{item.count && <small>{item.count}</small>}</button>)}</nav><div className="sidebar-bottom"><div className="workspace-label">ACCOUNT</div><a className="nav-item" href={profileRole === "farmer" ? "/buyer" : "/farmer"}><Icon name="users"/><span>Switch workspace</span></a><button className="nav-item" onClick={() => notify("Settings are ready to connect to your workspace.")}><Icon name="settings"/><span>Settings</span></button><a className="nav-item" href={process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true" ? "/" : "/auth/logout"}><Icon name="arrow"/><span>{process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true" ? "Choose workspace" : "Sign out"}</span></a><div className="profile-mini"><div className="avatar">{displayName.slice(0, 2).toUpperCase()}</div><div><strong>{profile?.full_name ?? "Loading profile…"}</strong><span>{profile?.business_name ?? accountLabel}</span></div><Icon name="chevron" size={15}/></div></div></aside>
    <main className="main-content"><header className="topbar"><div className="breadcrumbs"><span>Workspace</span><b>/</b><strong>{active}</strong></div><div className="top-actions">{canAccessListings && <><a className="mobile-listings-link" href="/listings">My Listings</a><a className="mobile-listings-link" href="/quotations">Quotations</a><a className="mobile-listings-link" href="/insights">AI Insights</a><a className="mobile-listings-link" href="/price-advisor">AI Price Advisor</a></>}<div className="notification-wrap"><button className="icon-button" aria-label="Notifications" onClick={() => setNotificationsOpen((open) => !open)}><Icon name="bell"/>{notifications.some((item) => !item.read_at) && <i/>}</button>{notificationsOpen && <div className="notification-panel"><strong>Notifications</strong>{notifications.length === 0 ? <p>No notifications yet.</p> : notifications.slice(0, 5).map((item) => <div className="notification-item" key={item.id}><b>{item.title}</b><span>{item.body}</span><small>{new Date(item.created_at).toLocaleString("en-IN")}</small></div>)}</div>}</div><div className="top-avatar">{displayName.slice(0, 2).toUpperCase()}</div></div></header><div className="page-wrap">
      <section className="welcome-row"><div><p className="eyebrow">TUESDAY, 08 DECEMBER 2026</p><h1>Good morning, {displayName} <span>✦</span></h1><p className="muted">{accountLabel} workspace · Here&apos;s what&apos;s happening across your farm network.</p></div>{canAccessListings && <a className="primary-button" href="/listings"><Icon name="plus" size={17}/> Add New Listing</a>}</section>
      <section className="metrics"><Metric label="ACTIVE LISTINGS" value={String(dashboard?.metrics.activeListings ?? 0)} trend="" note="from your inventory" icon="leaf" color="green-bg"/><Metric label="AVAILABLE QUANTITY" value={`${dashboard?.metrics.availableQuantity ?? 0} MT`} trend="" note="across active listings" icon="box" color="blue-bg"/><Metric label="BUYER ENQUIRIES" value={String(dashboard?.metrics.incomingEnquiries ?? 0)} trend="" note="awaiting response" icon="leaf" color="gold-bg"/><Metric label="PENDING ORDERS" value={String(dashboard?.metrics.pendingOrders ?? 0)} trend="" note="in your pipeline" icon="users" color="purple-bg"/></section><section className="panel farmer-orders-panel"><div className="panel-head"><div><h2>Confirmed orders</h2><p>Orders created from accepted quotations</p></div><span className="status-badge active">{dashboard?.orders?.length ?? 0}</span></div>{dashboard?.orders?.length ? dashboard.orders.slice(0, 4).map((order) => <div className="farmer-order-row" key={order.id}><strong>Order {order.id.slice(0, 8)}</strong><span>{order.status.replace("_", " ")} · ₹{Number(order.total_amount).toLocaleString("en-IN")}</span><small>Deliver to {order.delivery_location}</small></div>) : <div className="empty-state">No confirmed orders yet.</div>}</section>
      <section className="content-grid"><div className="panel listings-panel"><div className="panel-head"><div><h2>Your produce listings</h2><p>Manage your inventory and availability</p></div><a className="text-button" href="/listings">View all <Icon name="arrow" size={15}/></a></div><div className="search-row"><div className="search-box"><Icon name="search" size={17}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search listings..."/></div><span className="filter-button">Live from Supabase</span></div><div className="listing-table"><div className="table-labels"><span>PRODUCE</span><span>AVAILABLE</span><span>PRICE / UNIT</span><span>STATUS</span><span/></div>{filtered.map((item) => <div className="listing-row" key={item.id}><div className="produce"><div className="crop-thumb green">{item.crop.slice(0, 2).toUpperCase()}</div><div><strong>{item.crop}</strong><span>{item.variety ?? "Variety not specified"}</span><small><Icon name="map" size={12}/> {item.location}</small></div></div><div><strong>{item.quantity} {item.unit}</strong><span className="updated">Updated {new Date(item.updated_at).toLocaleDateString()}</span></div><div><strong>₹{Number(item.price_per_unit).toLocaleString("en-IN")}</strong><span>/ {item.unit}</span></div><div><span className={`status ${item.status.toLowerCase()}`}><i/>{item.status}</span></div><button className="row-more" onClick={() => notify(`${item.crop} selected.`)}>•••</button></div>)}{filtered.length === 0 && <div className="empty-state">{dashboard ? `No listings match “${query}”.` : "Loading your listings…"}</div>}</div></div>
        <div className="side-stack"><div className="panel activity-panel"><div className="panel-head"><div><h2>Recent activity</h2><p>Latest updates from your network</p></div><span className="more-button">•••</span></div>{dashboard?.activities.length ? dashboard.activities.map((activity) => <Activity key={`${activity.type}-${activity.created_at}`} icon={activity.type === "order" ? "box" : "file"} tone={activity.type === "order" ? "blue" : "purple"} title={activity.title} text={activity.body} time={new Date(activity.created_at).toLocaleString()} />) : <div className="empty-state">{dashboard ? "No recent activity yet." : "Loading activity…"}</div>}<a className="activity-footer" href="/listings">Manage listings <Icon name="arrow" size={15}/></a></div><div className="insight-card"><div className="insight-icon">✦</div><div><p className="eyebrow">FARMLINK WORKFLOW</p><h3>Keep inventory current</h3><p>Active listings are visible to buyers in the marketplace.</p><a href="/listings">Manage your listings <Icon name="arrow" size={14}/></a></div></div></div></section>
      <section className="bottom-row"><div className="section-title"><div><h2>Order pipeline</h2><p>Track your active deals from enquiry to delivery</p></div><span className="text-button">Live order metrics</span></div><div className="pipeline"><Pipeline number={String(dashboard?.metrics.incomingEnquiries ?? 0)} title="Enquiries" note="Awaiting response" tone="purple-text"/><b>→</b><Pipeline number={String(dashboard?.metrics.incomingEnquiries ?? 0)} title="Negotiation" note="Incoming requests" tone="blue-text"/><b>→</b><Pipeline number={String(dashboard?.metrics.pendingOrders ?? 0)} title="Confirmed" note="In fulfilment" tone="orange-text"/><b>→</b><Pipeline number="—" title="Delivered" note="Order history" tone="green-text"/></div></section>
    </div></main>{toast && <div className="toast"><Icon name="check" size={16}/> {toast}</div>}</div>;
}

function BuyerDashboard({ profile, dashboard, error }: { profile: NonNullable<DashboardData["profile"]>; dashboard: DashboardData | null; error: string }) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  useEffect(() => { if (process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true") return; fetch("/api/notifications").then(async (response) => { if (!response.ok) return; const body = await response.json() as { notifications?: Notification[] }; setNotifications(body.notifications ?? []); }).catch(() => undefined); }, []);
  const nav = [
    { label: "Overview", icon: "grid" as IconName },
    { label: "Marketplace", icon: "leaf" as IconName, href: "/marketplace" },
    { label: "AI Matching", icon: "file" as IconName, href: "/recommendations" },
    { label: "My Requirements", icon: "file" as IconName, href: "/buyer/requirements" },
    { label: "My Quotations", icon: "box" as IconName, href: "/buyer/quotations" },
    { label: "Orders", icon: "box" as IconName, href: "/orders" },
    { label: "Logistics", icon: "truck" as IconName },
  ];
  const displayName = profile.full_name?.split(" ")[0] ?? "there";
  const sectionErrors = dashboard?.errors ?? {};
  return <div className="app-shell">
    <aside className="sidebar"><div className="brand"><div className="brand-mark"><Icon name="leaf" size={19}/></div><span>farmlink</span></div><div className="workspace-label">WORKSPACE</div><nav>{nav.map((item) => item.href ? <a key={item.label} href={item.href} className="nav-item"><Icon name={item.icon}/><span>{item.label}</span></a> : <button key={item.label} className="nav-item"><Icon name={item.icon}/><span>{item.label}</span></button>)}</nav><div className="sidebar-bottom"><div className="workspace-label">ACCOUNT</div><a className="nav-item" href="/farmer"><Icon name="users"/><span>Switch to Farmer</span></a><button className="nav-item"><Icon name="settings"/><span>Settings</span></button><a className="nav-item" href={process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true" ? "/" : "/auth/logout"}><Icon name="arrow"/><span>{process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true" ? "Choose workspace" : "Sign out"}</span></a><div className="profile-mini"><div className="avatar">{displayName.slice(0, 2).toUpperCase()}</div><div><strong>{profile.full_name ?? "Buyer"}</strong><span>{profile.business_name ?? "Bulk Buyer"}</span></div><Icon name="chevron" size={15}/></div></div></aside>
    <main className="main-content"><header className="topbar"><div className="breadcrumbs"><span>Workspace</span><b>/</b><strong>Overview</strong></div><div className="top-actions"><Link className="mobile-listings-link" href="/marketplace">Marketplace</Link><Link className="mobile-listings-link" href="/recommendations">AI Matching</Link><div className="notification-wrap"><button className="icon-button" aria-label="Notifications" onClick={() => setNotificationsOpen((open) => !open)}><Icon name="bell"/>{notifications.some((item) => !item.read_at) && <i/>}</button>{notificationsOpen && <div className="notification-panel"><strong>Notifications</strong>{notifications.length === 0 ? <p>No notifications yet.</p> : notifications.slice(0, 5).map((item) => <div className="notification-item" key={item.id}><b>{item.title}</b><span>{item.body}</span><small>{new Date(item.created_at).toLocaleString("en-IN")}</small></div>)}</div>}</div><div className="top-avatar">{displayName.slice(0, 2).toUpperCase()}</div></div></header><div className="page-wrap">
      <section className="welcome-row"><div><p className="eyebrow">TUESDAY, 08 DECEMBER 2026</p><h1>Good morning, {displayName} <span>✦</span></h1><p className="muted">Bulk Buyer workspace · Source active produce and manage your purchase pipeline.</p></div><Link className="primary-button" href="/marketplace"><Icon name="search" size={17}/> Browse Marketplace</Link></section>
      <section className="metrics"><Metric label="ACTIVE LISTINGS" value={String(dashboard?.metrics.activeListings ?? 0)} trend="" note="available to discover" icon="leaf" color="green-bg"/><Metric label="OPEN REQUIREMENTS" value={String(dashboard?.metrics.openRequirements ?? 0)} trend="" note="in your buying plan" icon="file" color="blue-bg"/><Metric label="QUOTATIONS" value={String(dashboard?.metrics.pendingQuotations ?? 0)} trend="" note="awaiting response" icon="box" color="gold-bg"/><Metric label="ACTIVE ORDERS" value={String(dashboard?.metrics.activeOrders ?? 0)} trend="" note="in your pipeline" icon="truck" color="purple-bg"/></section>
      <section className="content-grid"><div className="panel listings-panel"><div className="panel-head"><div><h2>Active produce marketplace</h2><p>Fresh listings from verified FarmLink producers</p></div><Link className="text-button" href="/marketplace">View marketplace <Icon name="arrow" size={15}/></Link></div>{error && <div className="notice error">{error}</div>}{Object.entries(sectionErrors).map(([section, message]) => <div className="notice error" key={section}>{section}: {message}</div>)}<div className="listing-table"><div className="table-labels"><span>PRODUCE</span><span>AVAILABLE</span><span>PRICE / UNIT</span><span>LOCATION</span><span/></div>{(dashboard?.listings ?? []).map((item) => <div className="listing-row" key={item.id}><div className="produce"><div className="crop-thumb green">{item.crop.slice(0, 2).toUpperCase()}</div><div><strong>{item.crop}</strong><span>{item.variety ?? "Variety not specified"} · {item.quality_grade ?? "Grade pending"}</span><small><Icon name="map" size={12}/> {item.location}</small></div></div><div><strong>{item.quantity} {item.unit}</strong><span className="updated">Active listing</span></div><div><strong>₹{Number(item.price_per_unit).toLocaleString("en-IN")}</strong><span>/ {item.unit}</span></div><div><span className="status active"><i/>active</span></div><Link className="row-more" href={`/marketplace/${item.id}`}>View</Link></div>)}{dashboard && dashboard.listings.length === 0 && !error && !sectionErrors.listings && <div className="empty-state">No active listings found.</div>}{!dashboard && !error && <div className="empty-state">Loading active listings…</div>}</div></div><div className="side-stack"><div className="panel activity-panel"><div className="panel-head"><div><h2>Recent activity</h2><p>Latest buyer updates</p></div></div>{dashboard?.activities.length ? dashboard.activities.map((activity) => <Activity key={`${activity.type}-${activity.created_at}`} icon={activity.type === "order" ? "box" : "file"} tone={activity.type === "order" ? "blue" : "purple"} title={activity.title} text={activity.body} time={new Date(activity.created_at).toLocaleString()} />) : <div className="empty-state">No recent buyer activity yet.</div>}</div></div></section>
      <section className="bottom-row"><div className="section-title"><div><h2>Buying pipeline</h2><p>Move from discovery to delivery</p></div><Link className="text-button" href="/marketplace">Find produce</Link></div><div className="pipeline"><Pipeline number={String(dashboard?.metrics.activeListings ?? 0)} title="Discovery" note="Active listings" tone="purple-text"/><b>→</b><Pipeline number={String(dashboard?.metrics.openRequirements ?? 0)} title="Requirements" note="Open buying plans" tone="blue-text"/><b>→</b><Pipeline number={String(dashboard?.metrics.pendingQuotations ?? 0)} title="Quotations" note="Awaiting response" tone="orange-text"/><b>→</b><Pipeline number={String(dashboard?.metrics.activeOrders ?? 0)} title="Orders" note="In fulfilment" tone="green-text"/></div></section>
    </div></main>
  </div>;
}

function Metric({label,value,trend,note,icon,color}:{label:string;value:string;trend:string;note:string;icon:IconName;color:string}) { return <div className="metric-card"><div className="metric-top"><span>{label}</span><div className={`metric-icon ${color}`}><Icon name={icon} size={16}/></div></div><strong>{value}</strong><p><em>{trend}</em> {note}</p></div>; }
function Activity({icon,tone,title,text,time}:{icon:IconName;tone:string;title:string;text:React.ReactNode;time:string}) { return <div className="activity-item"><div className={`activity-dot ${tone}`}><Icon name={icon} size={15}/></div><div><strong>{title}</strong><p>{text}</p><span>{time}</span></div></div>; }
function Pipeline({number,title,note,tone}:{number:string;title:string;note:string;tone:string}) { return <div><span className={`pipeline-number ${tone}`}>{number}</span><strong>{title}</strong><small>{note}</small></div>; }
