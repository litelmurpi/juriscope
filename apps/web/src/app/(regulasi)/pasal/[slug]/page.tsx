import { notFound } from "next/navigation";
import { JuriscopePageFrame } from "@/components/juriscope-landing";
import { regulationExamples } from "@/lib/regulation-examples";
import styles from "./pasal.module.css";
import { RegulationBreadcrumb } from "../../regulation-breadcrumb";

const examples = Object.entries(regulationExamples).flatMap(([key, regulation]) =>
  regulation.articles.map((article) => ({
    slug: key + "-" + article.number,
    title: regulation.title,
    article,
  })),
);

export function generateStaticParams() {
  return examples.map(({ slug }) => ({ slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const example = examples.find((item) => item.slug === slug);
  return { title: example ? `Pasal ${example.article.number} ${example.title} | Juriscope` : "Pasal | Juriscope" };
}

export default async function ArticlePreviewPage({ params }: Props) {
  const { slug } = await params;
  const example = examples.find((item) => item.slug === slug);
  if (!example) notFound();
  const { article, title } = example;
  const before = article.before.split(" ");
  const after = article.after.split(" ");
  const size = Math.min(before.length, after.length);
  let start = 0;
  let end = 0;
  while (start < size && before[start] === after[start]) start++;
  while (end < size - start && before.at(-1 - end) === after.at(-1 - end)) end++;
  const prefix = start ? before.slice(0, start).join(" ") + " " : "";
  const suffix = end ? " " + before.slice(-end).join(" ") : "";

  return (
    <JuriscopePageFrame>
      <article className={styles.page}>
        <RegulationBreadcrumb category="Pratinjau perbandingan" title={"Pasal " + article.number} />
        <header className={styles.heading}>
          <p>{title}</p>
          <h1>Pasal {article.number}</h1>
          <p>{article.note}</p>
        </header>
        <div className={styles.comparison}>
          <section aria-labelledby="versi-lama">
            <h2 id="versi-lama">Versi lama</h2>
            <p>{prefix}<del>{before.slice(start, before.length - end).join(" ")}</del>{suffix}</p>
          </section>
          <section aria-labelledby="versi-baru">
            <h2 id="versi-baru">Versi baru</h2>
            <p>{prefix}<ins>{after.slice(start, after.length - end).join(" ")}</ins>{suffix}</p>
          </section>
        </div>
      </article>
    </JuriscopePageFrame>
  );
}
