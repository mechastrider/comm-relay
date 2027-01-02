import { Toasts } from "./components/Toasts";
import { SaveStatusProvider } from "./app/save-status";
import { StrictMode, Suspense, lazy, Component, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { createHashRouter, RouterProvider, Navigate } from "react-router";
import { LocaleProvider } from "./app/locale";
import { RuntimeProvider, useRuntime } from "./app/runtime";
import { AIMessages } from "./features/ai-messages/AIMessages";
import { Scenes } from "./features/scenes/Scenes";
import { SceneDock } from "./features/scenes/SceneDock";
import { Interactive } from "./features/ai-messages/Interactive";
import { Shell } from "./app/Shell";
import { Wordmark } from "./components/Wordmark";
const Settings = lazy(() =>
  import("./features/settings/Settings").then((module) => ({
    default: module.Settings,
  })),
);
const About = lazy(() =>
  import("./features/About").then((module) => ({ default: module.About })),
);
const Studio = lazy(() =>
  import("./features/studio/Studio").then((module) => ({
    default: module.Studio,
  })),
);
import { Contracts } from "./features/live/Contracts";
import { Live } from "./features/live/Live";
import { LeaderboardProvider } from "./features/live/leaderboard-store";
import { MessagesProvider } from "./features/live/MessagesProvider";
const Viewers = lazy(() =>
  import("./features/audience/Viewers").then((module) => ({
    default: module.Viewers,
  })),
);
import { Audience } from "./features/audience/Audience";
const Archive = lazy(() =>
  import("./features/audience/Archive").then((module) => ({
    default: module.Archive,
  })),
);
const History = lazy(() =>
  import("./features/audience/History").then((module) => ({
    default: module.History,
  })),
);
const Catalog = lazy(() =>
  import("./features/catalog/Catalog").then((module) => ({
    default: module.Catalog,
  })),
);
const Progression = lazy(() =>
  import("./features/audience/Progression").then((module) => ({
    default: module.Progression,
  })),
);
import { NavigationProvider } from "./app/navigation";
import "./styles.css";

class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error)
      return (
        <main role="alert">
          <h1>
            <Wordmark />
          </h1>
          <p>{this.state.error.message}</p>
          <button onClick={() => location.reload()}>
            Reload / Перезагрузить
          </button>
        </main>
      );
    return this.props.children;
  }
}
function AboutPage() {
  const { diagnostics } = useRuntime();
  return <About version={diagnostics?.app_version ?? "unknown"} />;
}
function DockQueue() {
  return (
    <main style={{ height: "100dvh", overflow: "auto", padding: "0.5rem" }}>
      <AIMessages surface="queue" dock onDirtyChange={ignoreDirty} />
    </main>
  );
}
function ignoreDirty() {
  /* Queue has no editable configuration. */
}

// Register before the router. A typed fragment has no router state, so
// supply the missing index before it computes the Back/Forward delta.
let currentIndex = window.history.state?.idx ?? 0;
window.addEventListener("popstate", () => {
  if (window.history.state == null) {
    window.history.replaceState({idx: currentIndex + 1, key: Math.random().toString(36).slice(2)}, "");
  }
  currentIndex = window.history.state.idx;
});

const router = createHashRouter([
  {
    path: "/dock-contracts",
    element: (
      <main style={{ height: "100dvh", overflow: "auto", padding: "0.5rem" }}>
        <Contracts />
      </main>
    ),
  },
  { path: "/dock-scenes", element: <SceneDock /> },
  { path: "/dock-queue", element: <DockQueue /> },
  {
    element: <Shell />,
    children: [
      { index: true, element: <Navigate to="/live" replace /> },
      { path: "/live/:tab?", element: <Live /> },
      {
        path: "/interactive/queue",
        element: <Navigate to="/live/review" replace />,
      },
      {
        path: "/interactive/settings",
        element: <Navigate to="/settings/speech" replace />,
      },
      {
        path: "/interactive/speech",
        element: <Navigate to="/settings/speech" replace />,
      },
      {
        path: "/interactive/commands/direct",
        element: <Navigate to="/interactive/characters" replace />,
      },
      {
        path: "/interactive/reactions/actions",
        element: <Navigate to="/interactive/commands" replace />,
      },
      {
        path: "/interactive/settings/providers",
        element: <Navigate to="/settings/providers" replace />,
      },
      { path: "/scenes", element: <Scenes /> },
      { path: "/interactive/:section?/:mode?", element: <Interactive /> },
      {
        path: "/settings/experimental",
        element: <Navigate to="/settings/speech" replace />,
      },
      { path: "/studio/:surface?", element: <Studio /> },
      {
        path: "/audience",
        element: <Audience />,
        children: [
          { index: true, element: <Viewers /> },
          { path: "progression", element: <Progression /> },
          {
            path: "greetings",
            element: <Navigate to="/interactive/reactions" replace />,
          },
          { path: "archive", element: <Archive /> },
          {
            path: "history",
            element: <Navigate to="/awards/history" replace />,
          },
          {
            path: "commands",
            element: <Navigate to="/interactive/commands" replace />,
          },
          { path: "awards", element: <Navigate to="/awards" replace /> },
        ],
      },
      {
        path: "/awards",
        element: <Audience awards />,
        children: [
          { index: true, element: <Catalog kind="awards" /> },
          { path: "history", element: <History /> },
        ],
      },
      { path: "/settings/about", element: <Navigate to="/about" replace /> },
      { path: "/settings/:section?/:leaf?", element: <Settings /> },
      { path: "/about", element: <AboutPage /> },
      { path: "*", element: <Navigate to="/live" replace /> },
    ],
  },
]);
router.subscribe(() => {
  currentIndex = window.history.state?.idx ?? currentIndex;
});

const root = document.getElementById("root");
if (!root) throw new Error("Admin root is missing");
// A stable gutter only consumes layout space with classic scrollbars.
// Measure the host WebView before rendering so hovering never moves an action.
const probe = document.createElement("div");
probe.style.cssText =
  "position:fixed;visibility:hidden;width:64px;height:64px;overflow:scroll;scrollbar-width:thin";
document.body.append(probe);
document.documentElement.toggleAttribute(
  "data-overlay-scrollbars",
  probe.clientWidth === probe.offsetWidth,
);
probe.remove();

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <LocaleProvider>
        <RuntimeProvider>
          <SaveStatusProvider>
            <NavigationProvider>
              <Toasts>
                <LeaderboardProvider>
                  <MessagesProvider>
                    <Suspense fallback={<p role="status">CommRelay…</p>}>
                      <RouterProvider router={router} />
                    </Suspense>
                  </MessagesProvider>
                </LeaderboardProvider>
              </Toasts>
            </NavigationProvider>
          </SaveStatusProvider>
        </RuntimeProvider>
      </LocaleProvider>
    </ErrorBoundary>
  </StrictMode>,
);
