import { DeviceStatus } from "@/components/DeviceStatus";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { rpc } from "@/casework/model";
import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/useAuth";
import { AuthProvider } from "@/contexts/AuthContext";
import AppShell from "@/components/layout/AppShell";
import Auth from "@/pages/Auth";
import NotFound from "./pages/NotFound";
import { AdminAccessGate, BackOfficeAccessGate, OperationsAccessGate } from "@/components/access/AccessGate";

const Files = lazy(() => import("@/casework/Files"));
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const Projects = lazy(() => import("@/pages/Projects"));
const ProjectDetail = lazy(() => import("@/pages/ProjectDetail"));
const Tasks = lazy(() => import("@/pages/Tasks"));
const AiManagement = lazy(() => import("@/pages/AiManagement"));
const Costs = lazy(() => import("@/pages/Costs"));
const Infra = lazy(() => import("@/pages/Infra"));
const Integrations = lazy(() => import("@/pages/Integrations"));
const Checklists = lazy(() => import("@/pages/Checklists"));
const Reports = lazy(() => import("@/pages/Reports"));
const QaDashboard = lazy(() => import("@/pages/QaDashboard"));
const DesignRollout = lazy(() => import("@/pages/DesignRollout"));
const UserManagement = lazy(() => import("@/pages/UserManagement"));
const Operations = lazy(() => import("@/pages/Operations"));
const PortfolioRegistry = lazy(() => import("@/pages/PortfolioRegistry"));
const Partners = lazy(() => import("@/pages/Partners"));
const WorkBoard = lazy(() => import("@/pages/WorkBoard"));
const Crm = lazy(() => import("@/pages/Crm"));
const Marketing = lazy(() => import("@/pages/Marketing"));
const Compliance = lazy(() => import("@/pages/Compliance"));
const ActionCentre = lazy(() => import("@/pages/ActionCentre"));
const CaseDesk = lazy(() => import("@/pages/CaseDesk"));
const LaunchControl = lazy(() => import("@/pages/LaunchControl"));
const ClientNetwork = lazy(() => import("@/pages/ClientNetwork"));
const BackOffice = lazy(() => import("@/pages/BackOffice"));

const queryClient = new QueryClient();

function ProtectedRoutes() {
  const { session, loading, signOut } = useAuth();
  const boundary = useQuery({
    queryKey: ["files-only", session?.user.id],
    enabled: !!session,
    queryFn: async () => rpc("compass_staff_only", {}),
    retry: false,
    gcTime: 0,
  });
  
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-sm text-muted-foreground">Loading…</div>
      </div>
    );
  }
  
  if (!session) return <Navigate to="/auth" state={{files:window.location.pathname==="/files"?window.location.search:null}} replace />;
  
  if (boundary.isLoading) return <p role="status">Checking workspace…</p>;
  if (boundary.isError || typeof boundary.data !== "boolean") {
    return (
      <main className="p-6 space-y-4">
        <p role="alert">Could not confirm access. Check your connection or sign in again.</p>
        <button className="mr-5 underline" onClick={() => boundary.refetch()}>Try again</button>
        <button className="underline" onClick={signOut}>Sign out</button>
      </main>
    );
  }
  if (boundary.data === true) return <Suspense fallback={<p>Opening files…</p>}><Files /></Suspense>;
  // Actual restrictions are enforced by Postgres independently of the route.
  return (
    <Routes>
      <Route path="/files" element={<Suspense fallback={<p>Opening files…</p>}><Files /></Suspense>} />
      <Route element={<AppShell />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/projects" element={<Projects />} />
        <Route path="/projects/:id" element={<ProjectDetail />} />
        <Route path="/portfolio" element={<PortfolioRegistry />} />
        <Route path="/operations" element={<OperationsAccessGate><Operations /></OperationsAccessGate>} />
        <Route path="/work-board" element={<OperationsAccessGate><WorkBoard /></OperationsAccessGate>} />
        <Route path="/actions" element={<OperationsAccessGate><ActionCentre /></OperationsAccessGate>} />
        <Route path="/case-desk" element={<OperationsAccessGate><CaseDesk /></OperationsAccessGate>} />
        <Route path="/launch-control" element={<OperationsAccessGate><LaunchControl /></OperationsAccessGate>} />
        <Route path="/client-network" element={<OperationsAccessGate><ClientNetwork /></OperationsAccessGate>} />
        <Route path="/back-office" element={<BackOfficeAccessGate><BackOffice /></BackOfficeAccessGate>} />
        <Route path="/crm" element={<OperationsAccessGate><Crm /></OperationsAccessGate>} />
        <Route path="/compliance" element={<OperationsAccessGate><Compliance /></OperationsAccessGate>} />
        <Route path="/partners" element={<OperationsAccessGate><Partners /></OperationsAccessGate>} />
        <Route path="/marketing" element={<OperationsAccessGate><Marketing /></OperationsAccessGate>} />
        <Route path="/tasks" element={<Tasks />} />
        <Route path="/costs" element={<Costs />} />
        <Route path="/infra" element={<Infra />} />
        <Route path="/integrations" element={<Integrations />} />
        <Route path="/checklists" element={<Checklists />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/qa" element={<QaDashboard />} />
        <Route path="/design-rollout" element={<OperationsAccessGate><DesignRollout /></OperationsAccessGate>} />
        <Route path="/ai-management" element={<AdminAccessGate><AiManagement /></AdminAccessGate>} />
        <Route path="/users" element={<AdminAccessGate><UserManagement /></AdminAccessGate>} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

function AuthRoute() {
  const {state}=useLocation();
  const { session, loading } = useAuth();
  if (loading) return null;
  if (session) return <Navigate to={typeof state?.files==="string" && (!state.files||state.files.startsWith("?"))?"/files"+state.files:"/"} replace />;
  return <Auth />;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <DeviceStatus />
      <Toaster />
      <Sonner />
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/auth" element={<AuthRoute />} />
            <Route path="/*" element={<ProtectedRoutes />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
