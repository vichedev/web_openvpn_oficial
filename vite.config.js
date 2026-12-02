import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import tailwindcss from "@tailwindcss/vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        // Las librerias pesadas van a su propio chunk: cambian mucho menos que
        // el codigo de la app, asi el navegador las cachea entre despliegues.
        // Por ruta del modulo y no por nombre de paquete: asi entran tambien
        // los plugins (gsap/ScrollTrigger, gsap/MotionPathPlugin...).
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          const pkg = (re) => re.test(id.replaceAll("\\", "/"));
          if (pkg(/\/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//)) return "react";
          if (pkg(/\/node_modules\/(framer-motion|motion-dom|motion-utils)\//)) return "motion";
          if (pkg(/\/node_modules\/(gsap|@gsap\/react)\//)) return "gsap";
          if (pkg(/\/node_modules\/sweetalert2(-react-content)?\//)) return "alerts";
          return undefined;
        },
      },
    },
  },
});
