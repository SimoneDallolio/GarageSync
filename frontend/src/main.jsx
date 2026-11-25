import React from "react"; 
import ReactDOM from "react-dom/client";

import App from "./App";
import "leaflet/dist/leaflet.css";
import "./index.css";

/** Entry point for the React application
 * individua il container nel doom, crea la radice albero e renderizza il componente App all'interno del container
 */
ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
