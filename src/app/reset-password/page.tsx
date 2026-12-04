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

export default function ResetPasswordPage() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setErrorMessage("");

    const formData = new FormData(event.currentTarget);
    const password = String(formData.get("password") ?? "");
    const confirmation = String(formData.get("confirmation") ?? "");
    if (password !== confirmation) {
      setErrorMessage("Les mots de passe ne correspondent pas.");
      return;
    }

    setIsLoading(true);
    const { error } = await createClient().auth.updateUser({ password });
    setIsLoading(false);
    if (error) {
      setErrorMessage("Impossible de modifier le mot de passe. Demandez un nouveau lien.");
      return;
    }

    setMessage("Votre mot de passe a été modifié. Vous allez être redirigé.");
    window.setTimeout(() => {
      router.replace("/");
      router.refresh();
    }, 900);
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
            <p className="text-sm font-medium text-primary">Sécurité du compte</p>
            <CardTitle id="reset-title" className="text-2xl">Créer un nouveau mot de passe</CardTitle>
            <CardDescription>Choisissez un mot de passe sécurisé d’au moins huit caractères.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-5 px-6 pb-7">
          <form className="grid gap-4" onSubmit={handleSubmit}>
            <label className="grid gap-2 text-sm font-medium" htmlFor="password">
              Nouveau mot de passe
              <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
            </label>
            <label className="grid gap-2 text-sm font-medium" htmlFor="confirmation">
              Confirmer le mot de passe
              <Input id="confirmation" name="confirmation" type="password" autoComplete="new-password" minLength={8} required />
            </label>
            {errorMessage && <Alert variant="destructive"><AlertDescription>{errorMessage}</AlertDescription></Alert>}
            {message && <Alert><AlertDescription>{message}</AlertDescription></Alert>}
            <Button className="w-full" type="submit" disabled={isLoading}>
            {isLoading ? "Modification…" : "Modifier le mot de passe"}
            </Button>
          </form>
          <Button variant="link" className="w-full" render={<Link href="/login" />}>Retour à la connexion</Button>
        </CardContent>
      </Card>
    </main>
  );
}
