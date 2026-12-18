import "server-only";

import { join } from "node:path";
import { Document, Font, Link, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { z } from "zod";
import type { rdpuExportResponseSchema } from "@/lib/workspace/contract";

type ExportData = z.infer<typeof rdpuExportResponseSchema>;

// Static regular TTFs generated from the matching public/fonts WOFF2 files.
Font.register({ family: "Newsreader", src: join(process.cwd(), "src/lib/export/fonts/newsreader.ttf") });
Font.register({ family: "Instrument Sans", src: join(process.cwd(), "src/lib/export/fonts/instrument-sans.ttf") });

const styles = StyleSheet.create({
  page: { padding: 48, paddingBottom: 58, color: "#171717", fontFamily: "Instrument Sans", fontSize: 11 },
  body: { lineHeight: 1.45 },
  brand: { fontSize: 10, letterSpacing: 2, marginBottom: 12 },
  title: { fontFamily: "Newsreader", fontSize: 35, lineHeight: 1.1, marginBottom: 8 },
  subtitle: { fontSize: 13, marginBottom: 14 },
  heading: { fontFamily: "Newsreader", fontSize: 22, lineHeight: 1.2, marginTop: 22, marginBottom: 6 },
  label: { fontSize: 10, color: "#555555", marginTop: 8, marginBottom: 3 },
  source: { color: "#171717", textDecoration: "underline", marginTop: 4 },
  item: { marginBottom: 4 },
  article: { borderTopWidth: 1, borderTopColor: "#dddddd", marginTop: 15 },
  footer: { position: "absolute", bottom: 26, left: 48, right: 48, color: "#555555", textAlign: "right", fontSize: 9 },
});

const severity = { low: "Rendah", medium: "Sedang", high: "Kritis" };

export function renderRdpuPdf({ regulation, summary, articles }: ExportData) {
  return renderToBuffer(
    <Document title="Surat Masukan RDPU" author="Juriscope" language="id-ID">
      <Page size="A4" style={styles.page}>
        <Text fixed style={styles.footer} render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        <View style={styles.body}>
          <Text style={styles.brand}>JURISCOPE</Text>
          <Text style={styles.title}>Surat Masukan RDPU</Text>
          <Text style={styles.subtitle}>{regulation.title}</Text>

          <Text style={styles.heading} minPresenceAhead={42}>Ringkasan regulasi</Text>
          {regulation.status && <Text>Status: {regulation.status}</Text>}
          {regulation.beforeLabel && <Text>Versi sebelum: {regulation.beforeLabel}</Text>}
          {(regulation.beforeLabel || regulation.afterLabel !== regulation.title) && (
            <Text>{regulation.beforeLabel ? "Versi sesudah" : "Versi yang ditinjau"}: {regulation.afterLabel}</Text>
          )}
          <Text>{summary.articleCount} unit ditinjau · {summary.riskCount} temuan risiko</Text>
          {regulation.sourceUrl && <Link src={regulation.sourceUrl} style={styles.source}>Buka naskah resmi</Link>}

          <Text style={styles.heading} minPresenceAhead={30}>Pasal prioritas</Text>
          {articles.length === 0 && <Text>Belum ada perubahan pada perbandingan ini.</Text>}
          {articles.map(({ unitId, label, risks }, index) => (
            <Text key={unitId} style={styles.item}>{index + 1}. {label} · {risks.length} temuan</Text>
          ))}

          {articles.map((article) => (
            <View key={article.unitId} style={styles.article}>
              <Text style={styles.heading} minPresenceAhead={40}>{article.label}</Text>
              {article.risks.map(({ code, message, severity: level }, index) => (
                <Text key={code + index} style={styles.item}>{severity[level]} · {message}</Text>
              ))}
              <Text style={styles.label} minPresenceAhead={24}>Sebelum</Text>
              <Text>
                {article.before ??
                  (regulation.beforeLabel
                    ? "Belum ada pada versi sebelumnya (baru ditambahkan)."
                    : article.articleRef
                      ? "Versi sebelumnya belum dipilih."
                      : "Unit ini belum tercantum.")}
              </Text>
              <Text style={styles.label} minPresenceAhead={24}>Sesudah</Text>
              <Text>{article.after ?? "Unit ini dihapus."}</Text>
              {article.articleRef && (
                <>
                  <Text style={styles.label} minPresenceAhead={24}>Klaster masukan publik</Text>
                  {article.clusters.length === 0 && <Text>Belum ada masukan terbit.</Text>}
                  {article.clusters.map(({ keywords, commentIds, excerpt }) => (
                    <View key={commentIds[0]} style={styles.item}>
                      <Text minPresenceAhead={18}>{[...keywords, commentIds.length + " masukan"].join(" · ")}</Text>
                      <Text>{excerpt}</Text>
                    </View>
                  ))}
                  <Text style={styles.label} minPresenceAhead={24}>Usulan redaksi</Text>
                  {article.proposals.length === 0 && <Text>Belum ada usulan redaksi terbit.</Text>}
                  {article.proposals.map(({ commentId, text }) => <Text key={commentId} style={styles.item}>{text}</Text>)}
                  {article.hasMoreComments && <Text style={styles.label}>Menampilkan 200 masukan terbit terbaru.</Text>}
                </>
              )}
            </View>
          ))}
        </View>
      </Page>
    </Document>,
  );
}
