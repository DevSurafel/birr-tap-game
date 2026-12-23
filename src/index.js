import React from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { Provider } from "react-redux";
import "./index.css";
import App from "./App";
import ErrorCom from "./Components/ErrorCom";
import Plutos from "./pages/Plutos";
import Ref from "./pages/Ref";
import Tasks from "./pages/Tasks";
import Boost from "./pages/Boost";
import Cards from "./pages/Cards";
import Stats from "./pages/Stats";
import store from "./store";

const router = createBrowserRouter([
  {
    path: "/",
    element: <App />,
    errorElement: <ErrorCom />,
    children: [
      { path: "/", element: <Plutos /> },
      { path: "/ref", element: <Ref /> },
      { path: "/tasks", element: <Tasks /> },
      { path: "/boost", element: <Boost /> },
      { path: "/cards", element: <Cards /> },
      { path: "/stats", element: <Stats /> },
    ],
  },
]);

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
  </React.StrictMode>
);
