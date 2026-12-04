"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setIsLoading(true);

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });

    setIsLoading(false);
    if (error) {
      setErrorMessage("Connexion impossible. Vérifiez votre e-mail et votre mot de passe.");
      return;
    }

    router.replace("/");
    router.refresh();
  }

  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 py-8">
      <Card className="w-full max-w-md">
        <CardHeader className="gap-5 px-6 pt-7">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-xl bg-primary text-primary-foreground">
              <ShieldCheck aria-hidden="true" className="size-6" />
            </span>
            <div>
              <p className="font-semibold">Skoto</p>
              <p className="text-xs text-muted-foreground">Gestion scoute</p>
            </div>
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-primary">Bienvenue</p>
            <CardTitle id="login-title" className="text-2xl">Connectez-vous</CardTitle>
            <CardDescription>Accédez à l’espace de gestion de votre groupe.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-5 px-6 pb-7">
          <form className="grid gap-4" onSubmit={handleSubmit}>
            <label className="grid gap-2 text-sm font-medium" htmlFor="email">
              Adresse e-mail
              <Input id="email" name="email" type="email" autoComplete="email" required />
            </label>
            <label className="grid gap-2 text-sm font-medium" htmlFor="password">
              Mot de passe
              <Input id="password" name="password" type="password" autoComplete="current-password" required />
            </label>
            {errorMessage && <Alert variant="destructive"><AlertDescription>{errorMessage}</AlertDescription></Alert>}
            <Button className="w-full" type="submit" disabled={isLoading}>
            {isLoading ? "Connexion…" : "Se connecter"}
            </Button>
          </form>
          <Button variant="link" className="w-full" render={<Link href="/forgot-password" />}>
            Mot de passe oublié ?
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
