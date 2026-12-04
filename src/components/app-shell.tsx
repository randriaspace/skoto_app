"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  CalendarDays,
  CircleDollarSign,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  Users,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { TooltipProvider } from "@/components/ui/tooltip"
import { createClient } from "@/lib/supabase/client"

const navigation = [
  { href: "/", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/members", label: "Membres", icon: Users },
  { href: "/finances", label: "Finances", icon: CircleDollarSign },
  { href: "/activities", label: "Activités", icon: CalendarDays },
  { href: "/organization", label: "Organisation", icon: ShieldCheck },
  { href: "/settings", label: "Paramètres", icon: Settings },
]

function getThemeSnapshot() {
  return document.documentElement.classList.contains("dark") ? "dark" : "light"
}

function subscribeToTheme(callback: () => void) {
  window.addEventListener("skoto-theme-change", callback)
  return () => window.removeEventListener("skoto-theme-change", callback)
}

function getServerThemeSnapshot() {
  return "light"
}

type AppShellProps = {
  fullName: string
  role: string
  children: React.ReactNode
}

function NavigationLinks({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Navigation principale" className="grid gap-1">
      {navigation.map(({ href, label, icon: Icon }) => {
        const active = pathname === href
        return (
          <Button
            key={href}
            variant={active ? "secondary" : "ghost"}
            className="w-full justify-start gap-3"
            render={<Link href={href} />}
            aria-current={active ? "page" : undefined}
          >
            <Icon aria-hidden="true" />
            {label}
          </Button>
        )
      })}
    </nav>
  )
}

export function AppShell({ fullName, role, children }: AppShellProps) {
  const pathname = usePathname()
  const router = useRouter()
  const theme = React.useSyncExternalStore(
    subscribeToTheme,
    getThemeSnapshot,
    getServerThemeSnapshot,
  )
  const [signOutError, setSignOutError] = React.useState<string | null>(null)
  const [themeError, setThemeError] = React.useState<string | null>(null)

  const initials = fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toLocaleUpperCase("fr-FR")

  function toggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark"
    const root = document.documentElement
    root.classList.toggle("dark", nextTheme === "dark")
    root.dataset.theme = nextTheme
    window.dispatchEvent(new Event("skoto-theme-change"))

    try {
      window.localStorage.setItem("skoto-theme", nextTheme)
      setThemeError(null)
    } catch {
      setThemeError("Le thème a changé, mais sa préférence n’a pas pu être enregistrée.")
    }
  }

  async function signOut() {
    setSignOutError(null)
    const { error } = await createClient().auth.signOut()
    if (error) {
      setSignOutError(`La déconnexion a échoué : ${error.message}`)
      return
    }

    router.push("/login")
    router.refresh()
  }

  return (
    <TooltipProvider>
      <div className="min-h-screen bg-background text-foreground md:grid md:grid-cols-[248px_minmax(0,1fr)]">
        <aside className="hidden border-r bg-card md:flex md:flex-col">
          <div className="flex items-center gap-3 border-b px-5 py-5">
            <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground">
              <ShieldCheck aria-hidden="true" className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold leading-tight">Skoto</p>
              <p className="text-xs text-muted-foreground">Gestion scoute</p>
            </div>
          </div>
          <div className="flex-1 space-y-5 p-3">
            <p className="px-3 pt-1 text-xs font-medium text-muted-foreground">Espace de travail</p>
            <NavigationLinks pathname={pathname} />
          </div>
          <div className="flex items-center gap-3 border-t p-4">
            <Avatar>
              <AvatarFallback>{initials || "S"}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{fullName}</p>
              <Badge variant="outline" className="mt-1">{role}</Badge>
            </div>
          </div>
        </aside>

        <div className="min-w-0">
          <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur supports-backdrop-filter:bg-background/80 md:px-6">
            <Sheet>
              <SheetTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="md:hidden"
                    aria-label="Ouvrir la navigation"
                  />
                }
              >
                <Menu aria-hidden="true" />
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-0">
                <div className="border-b px-5 py-5">
                  <SheetTitle>Skoto</SheetTitle>
                  <p className="mt-1 text-xs text-muted-foreground">Gestion scoute</p>
                </div>
                <div className="p-3">
                  <NavigationLinks pathname={pathname} />
                </div>
                <div className="mt-auto flex items-center gap-3 border-t p-4">
                  <Avatar>
                    <AvatarFallback>{initials || "S"}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{fullName}</p>
                    <p className="text-xs text-muted-foreground">{role}</p>
                  </div>
                </div>
              </SheetContent>
            </Sheet>

            <div className="ml-auto flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={toggleTheme}
                aria-label={`Activer le thème ${theme === "dark" ? "clair" : "sombre"}`}
                title={`Thème ${theme === "dark" ? "clair" : "sombre"}`}
              >
                {theme === "dark"
                  ? <Sun aria-hidden="true" />
                  : <Moon aria-hidden="true" />}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => void signOut()}
                aria-label="Se déconnecter"
                title="Se déconnecter"
              >
                <LogOut aria-hidden="true" />
              </Button>
            </div>
          </header>

          <main className="mx-auto w-full max-w-[1440px] space-y-6 p-4 md:p-6 lg:p-8">
            {themeError && (
              <Alert variant="destructive">
                <AlertDescription>{themeError}</AlertDescription>
              </Alert>
            )}
            {signOutError && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{signOutError}</AlertDescription>
              </Alert>
            )}
            {children}
          </main>
        </div>
      </div>
    </TooltipProvider>
  )
}
