"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setErrorMessage("");
    setIsLoading(true);

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "").trim();
    const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || window.location.origin;
    const redirectTo = new URL("/auth/callback", appUrl);
    redirectTo.searchParams.set("next", "/reset-password");
    const { error } = await createClient().auth.resetPasswordForEmail(email, {
      redirectTo: redirectTo.toString(),
    });

    setIsLoading(false);
    if (error) {
      setErrorMessage("Impossible d’envoyer le lien. Vérifiez l’adresse et réessayez.");
      return;
    }
    setMessage("Si cette adresse est associée à un compte, un lien de réinitialisation va être envoyé.");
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
            <p className="text-sm font-medium text-primary">Récupération du compte</p>
            <CardTitle id="forgot-title" className="text-2xl">Mot de passe oublié</CardTitle>
            <CardDescription>Nous vous enverrons un lien pour choisir un nouveau mot de passe.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-5 px-6 pb-7">
          <form className="grid gap-4" onSubmit={handleSubmit}>
            <label className="grid gap-2 text-sm font-medium" htmlFor="email">
              Adresse e-mail
              <Input id="email" name="email" type="email" autoComplete="email" required />
            </label>
            {errorMessage && <Alert variant="destructive"><AlertDescription>{errorMessage}</AlertDescription></Alert>}
            {message && <Alert><AlertDescription>{message}</AlertDescription></Alert>}
            <Button className="w-full" type="submit" disabled={isLoading}>
            {isLoading ? "Envoi…" : "Envoyer le lien"}
            </Button>
          </form>
          <Button variant="link" className="w-full" render={<Link href="/login" />}>Retour à la connexion</Button>
        </CardContent>
      </Card>
    </main>
  );
}
