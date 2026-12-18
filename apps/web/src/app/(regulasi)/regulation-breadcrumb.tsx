import styles from "./discovery.module.css";

export function RegulationBreadcrumb({ category, title }: { category: string; title: string }) {
  return (
    <nav aria-label="Jejak navigasi" className={styles.breadcrumb}>
      <ol>
        <li><a href="/">Beranda</a></li>
        <li><a href={"/jelajah?" + new URLSearchParams({ q: category })}>{category}</a></li>
        <li aria-current="page">{title}</li>
      </ol>
    </nav>
  );
}
