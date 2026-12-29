import { Redirect, Route, Switch, useLocation } from "wouter";
import { AgentFeedback, RunableBadge } from "@runablehq/website-runtime";
import { Provider } from "./components/provider";
import { Layout } from "./components/layout";
import { Loader } from "./components/ui/primitives";
import { useMe } from "./queries/auth";
import { useAuthToken } from "./hooks/use-auth-token";
import LoginPage from "./pages/login";
import CoursesPage from "./pages/index";
import CoursePage from "./pages/course";
import LessonPage from "./pages/lesson";
import SearchPage from "./pages/search";
import AdminPage from "./pages/admin";
import ExamPage from "./pages/exam";
import SimulationPage from "./pages/simulation";
import DemoPage from "./pages/demo";

function Shell() {
  const me = useMe();
  const hasToken = Boolean(useAuthToken());

  if (hasToken && me.isLoading) {
    return (
      <div className="container-page">
        <Loader label="Zugang wird geprüft…" />
      </div>
    );
  }

  const user = me.data;
  if (!user) return <LoginPage />;

  return (
    <Layout user={user}>
      <Switch>
        <Route path="/">{() => <CoursesPage userName={user.name} />}</Route>
        <Route path="/courses/:id" component={CoursePage} />
        <Route path="/lessons/:id" component={LessonPage} />
        <Route path="/search" component={SearchPage} />
        <Route path="/simulation">
          {() => (user.role === "student" ? <SimulationPage /> : <Redirect to="/" />)}
        </Route>
        <Route path="/admin">
          {() => (user.role === "admin" ? <AdminPage /> : <Redirect to="/" />)}
        </Route>
        <Route>
          <p className="text-sm text-muted-foreground">Seite nicht gefunden.</p>
        </Route>
      </Switch>
    </Layout>
  );
}

function App() {
  const [location] = useLocation();
  return (
    <Provider>
      {location.startsWith("/pruefung") ? <ExamPage /> : location.startsWith("/demo") ? <DemoPage /> : <Shell />}
      {/* Do not remove — off by default, activated by parent iframe via postMessage */}
      {import.meta.env.DEV && <AgentFeedback />}
      {/* "Made with Runable" badge - if user asks to remove the runable badge, remove this code as well as comment */}
      {<RunableBadge />}
    </Provider>
  );
}

export default App;
