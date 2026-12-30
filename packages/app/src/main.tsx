import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app.tsx";
import "./styles.css";
import { WorkspaceProvider } from "./workspace.tsx";

createRoot(document.getElementById("root") as HTMLElement).render(
	<StrictMode>
		<WorkspaceProvider>
			<App />
		</WorkspaceProvider>
	</StrictMode>,
);
