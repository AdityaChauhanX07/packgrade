const date = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

export function SnapshotDate({ at }: { at: string }) {
  return <time dateTime={at}>{date.format(new Date(at))}</time>;
}
