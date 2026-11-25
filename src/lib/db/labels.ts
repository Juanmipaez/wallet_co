import { createClient } from "@/lib/db/server";

export type Label = {
  id: string;
  name: string;
  /** null for labels created inline that haven't been given a color yet. */
  color: string | null;
};

export type LabelWithUsage = Label & {
  /** How many transactions have this label. */
  useCount: number;
};

/** All of the signed-in user's labels (RLS), unsorted: use sortByName. */
export async function listLabels(): Promise<Label[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("labels").select("id, name, color");
  if (error) throw error;
  return data;
}

/** Labels with how many transactions use each (Settings › Labels), unsorted. */
export async function listLabelsWithUsage(): Promise<LabelWithUsage[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("labels")
    .select("id, name, color, transaction_labels (count)")
    .overrideTypes<
      { id: string; name: string; color: string | null; transaction_labels: { count: number }[] }[],
      { merge: false }
    >();
  if (error) throw error;
  return data.map(({ transaction_labels: uses, ...label }) => ({
    ...label,
    useCount: uses[0]?.count ?? 0,
  }));
}
