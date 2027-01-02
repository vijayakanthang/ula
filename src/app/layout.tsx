import { RestoreTheme } from "@/components/layout/Theme";
import "@fontsource-variable/bricolage-grotesque/index.css";
import "@fontsource-variable/plus-jakarta-sans/index.css";
import "@/styles/styles.css";
import "@/styles/motion.css";
import "@/styles/theme.css";
import "@/styles/glass.css";
export const metadata = {
  manifest: "/manifest.webmanifest",
  title: "Ula · Travel together",
  description:
    "Plan your days, share expenses and keep your group's travel memories together.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
      try {const t=localStorage.getItem("ula-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t} catch {}
      try {document.documentElement.dataset.motion=localStorage.getItem("ula-motion")||"system"} catch {}
      if(location.pathname==="/explore"){
       document.addEventListener("click",function early(e){
         if(!document.documentElement.dataset.filtersReady && e.target.closest?.("[data-open-filters]")){
           document.documentElement.dataset.pendingFilters="true"
           const panel=document.getElementById("trip-filters")
           if(panel&&!panel.open)panel.showModal()
         }
       },true)
      }`,
          }}
        />
      </head>
      <body>
        <RestoreTheme />
        {children}
      </body>
    </html>
  );
}
