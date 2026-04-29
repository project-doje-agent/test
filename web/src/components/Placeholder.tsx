import { PageHeader } from "./PageHeader";

export function Placeholder({ title, subtitle, body }: { title: string; subtitle: string; body: string }) {
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      <div className="placeholder">
        <div className="placeholder-mark">◇</div>
        <p>{body}</p>
      </div>
    </>
  );
}
