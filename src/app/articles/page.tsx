import { getPublishedArticles } from "@/lib/firebase/firestore";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageHeader, CtaBanner } from "@/components/shared/PageHeader";
import { formatDate } from "@/lib/utils";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Articles",
  description: "Writing notes, book insights, and ideas from Asmit Rajaramkar.",
};

export const revalidate = 300;

export default async function ArticlesPage() {
  const articles = await getPublishedArticles();
  const [featured, ...rest] = articles;

  return (
    <div className="bg-[#FAFAF7] min-h-screen">
      <PageHeader
        eyebrow="Writing & Ideas"
        title="Articles"
        subtitle="Notes, insights & ideas from the author"
        meta={articles.length > 0 ? [{ label: "Articles", value: articles.length }] : undefined}
      />

      <section className="py-10 lg:py-14">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
          {articles.length === 0 ? (
            <EmptyState title="No articles yet" description="Check back soon for writing notes and insights." actionLabel="Browse My Books" actionHref="/books" />
          ) : (
            <div className="flex flex-col gap-3">

              {/* Featured */}
              {featured && (
                <Link
                  href={`/articles/${featured.slug}`}
                  className="group bg-[#0D1F17] rounded-2xl p-8 sm:p-10 flex flex-col gap-5 hover:bg-[#162d22] transition-colors duration-300"
                >
                  <div className="flex items-center gap-3">
                    <span className="bg-white/10 text-white text-[9px] font-body font-bold uppercase tracking-widest px-2.5 py-1 rounded-full">
                      Featured
                    </span>
                    {featured.publishedAt && (
                      <p className="text-[11px] font-body text-white/40">{formatDate(featured.publishedAt)}</p>
                    )}
                  </div>
                  <h2 className="font-heading text-[26px] sm:text-[34px] font-bold text-white leading-tight max-w-2xl">
                    {featured.title}
                  </h2>
                  <p className="font-body text-[13px] text-white/60 leading-relaxed line-clamp-3 max-w-xl">
                    {featured.excerpt}
                  </p>
                  <span className="inline-flex items-center gap-2 text-[11px] font-body font-bold uppercase tracking-[0.12em] text-white/70 w-fit group-hover:text-white group-hover:gap-3 transition-all">
                    Read Article <ArrowRight size={12} />
                  </span>
                </Link>
              )}

              {/* Rest */}
              {rest.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {rest.map((article, i) => (
                    <Link
                      key={article.id}
                      href={`/articles/${article.slug}`}
                      className="group bg-white border border-[#ECEAE5] rounded-2xl p-6 flex flex-col gap-3 hover:border-[#203A2B]/25 hover:shadow-[0_8px_32px_rgba(0,0,0,0.07)] transition-all duration-300"
                    >
                      <div className="flex items-center justify-between">
                        {article.publishedAt && (
                          <p className="text-[10px] font-body uppercase tracking-[0.15em] text-[#B8B3AB]">
                            {formatDate(article.publishedAt)}
                          </p>
                        )}
                        <span className="text-[10px] font-body text-[#D0CCC6]">#{i + 2}</span>
                      </div>
                      <h2 className="font-heading text-[16px] font-bold text-[#111] group-hover:text-[#203A2B] transition-colors leading-snug line-clamp-2 flex-1">
                        {article.title}
                      </h2>
                      <p className="font-body text-[12px] text-[#777] leading-relaxed line-clamp-3">
                        {article.excerpt}
                      </p>
                      <span className="mt-1 inline-flex items-center gap-1.5 text-[10.5px] font-body font-bold uppercase tracking-[0.12em] text-[#203A2B] group-hover:gap-2.5 transition-all">
                        Read More <ArrowRight size={11} />
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      <CtaBanner eyebrow="The Collection" title="Enjoyed the articles?" subtitle="Explore the full book catalog." href="/books" label="Browse Books →" />
    </div>
  );
}
