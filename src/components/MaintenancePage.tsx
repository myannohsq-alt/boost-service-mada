import { Wrench } from "lucide-react";

/** Static notice: remains available even when Cloud auth and data are paused. */
export function MaintenancePage() {
  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-5 py-12 text-foreground">
      <section className="w-full max-w-lg rounded-3xl border border-border bg-card px-6 py-10 text-center shadow-xl sm:px-10">
        <p className="font-display text-sm font-bold tracking-widest text-primary">SMM B&amp;S</p>
        <div className="mx-auto mt-8 flex h-20 w-20 items-center justify-center rounded-2xl border border-primary/25 bg-primary/10">
          <Wrench className="h-9 w-9 text-primary" aria-hidden="true" />
        </div>
        <p className="mt-7 text-xs font-semibold uppercase tracking-widest text-primary">Fikojakojana vonjimaika</p>
        <h1 className="mt-3 text-3xl font-bold leading-tight sm:text-4xl">Mise à jour en cours</h1>
        <p className="mt-5 text-base leading-relaxed text-muted-foreground">
          Tsy mbola azo ampiasaina ny application amin’izao fotoana izao.
          Hampilaza izahay rehefa miverina mandeha ny tolotra.
        </p>
        <div className="my-7 h-px bg-border" />
        <p className="text-sm leading-relaxed text-muted-foreground">
          L’application est temporairement indisponible. Nous vous informerons dès la reprise du service.
        </p>
        <p className="mt-7 text-sm font-medium text-foreground">Misaotra amin’ny faharetanareo.</p>
      </section>
    </main>
  );
}