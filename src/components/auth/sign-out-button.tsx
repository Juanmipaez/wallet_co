import { signOut } from "@/app/(app)/actions";
import { Button } from "@/components/ui/button";

export function SignOutButton({ label }: { label: string }) {
  return (
    <form action={signOut}>
      <Button type="submit" variant="outline" className="h-11 px-4">
        {label}
      </Button>
    </form>
  );
}
