import { useState, useMemo } from "react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import MovieCard from "@/components/MovieCard";
import { useMovies, useGenres } from "@/hooks/useMovies";
import { Filter } from "lucide-react";
import MembershipGate from "@/components/MembershipGate";

const DECADES = [
  { label: "العشرات", start: 1910, end: 1919 },
  { label: "العشرينات", start: 1920, end: 1929 },
  { label: "الثلاثينات", start: 1930, end: 1939 },
  { label: "الأربعينات", start: 1940, end: 1949 },
  { label: "الخمسينيات", start: 1950, end: 1959 },
  { label: "الستينيات", start: 1960, end: 1969 },
  { label: "السبعينيات", start: 1970, end: 1979 },
  { label: "الثمانينيات", start: 1980, end: 1989 },
  { label: "التسعينيات", start: 1990, end: 1999 },
  { label: "الألفينيات", start: 2000, end: 2009 },
  { label: "العشرينيات", start: 2010, end: 2019 },
  { label: "من 2020 فصاعداً", start: 2020, end: 2026 },
];

const Movies = () => {
  const [selectedGenre, setSelectedGenre] = useState<string>("");
  const [selectedDecade, setSelectedDecade] = useState<string>("");

  const { data: movies = [], isLoading } = useMovies();
  const { data: genres = [] } = useGenres();

  const availableDecades = useMemo(
    () => DECADES.filter((d) => movies.some((m) => m.year >= d.start && m.year <= d.end)),
    [movies]
  );

  const filteredMovies = movies.filter((movie) => {
    if (selectedGenre && !movie.genre?.includes(selectedGenre)) return false;
    if (selectedDecade) {
      const decade = DECADES.find((d) => d.label === selectedDecade);
      if (decade && (movie.year < decade.start || movie.year > decade.end)) return false;
    }
    return true;
  });

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="pt-36 pb-20">
        <MembershipGate>
          <div className="container mx-auto px-4">
          {/* Page Header */}
          <div className="text-center mb-12">
            <h1 className="text-4xl md:text-5xl font-amiri font-bold text-gradient-gold mb-4">
              مكتبة الأفلام
            </h1>
            <p className="text-muted-foreground text-lg">
              تصفح مجموعتنا الشاملة من الأفلام العربية
            </p>
          </div>

          {/* Filters */}
          <div className="cinema-card p-6 mb-8">
            <div className="flex items-center gap-3 mb-4">
              <Filter className="w-5 h-5 text-gold" />
              <h3 className="text-lg font-bold text-foreground">تصفية النتائج</h3>
            </div>

            <div className="flex flex-wrap gap-4">
              {/* Genre Filter */}
              <div className="flex-1 min-w-[200px]">
                <label className="block text-sm text-muted-foreground mb-2">
                  التصنيف
                </label>
                <select
                  value={selectedGenre}
                  onChange={(e) => setSelectedGenre(e.target.value)}
                  className="w-full bg-secondary border border-gold/30 rounded-lg px-4 py-2 text-foreground focus:outline-none focus:border-gold transition-colors"
                >
                  <option value="">جميع التصنيفات</option>
                  {genres.map((genre) => (
                    <option key={genre} value={genre}>
                      {genre}
                    </option>
                  ))}
                </select>
              </div>

              {/* Decade Filter */}
              <div className="flex-1 min-w-[200px]">
                <label className="block text-sm text-muted-foreground mb-2">
                  الفترة
                </label>
                <select
                  value={selectedDecade || ""}
                  onChange={(e) => setSelectedDecade(e.target.value)}
                  className="w-full bg-secondary border border-gold/30 rounded-lg px-4 py-2 text-foreground focus:outline-none focus:border-gold transition-colors"
                >
                  <option value="">جميع الفترات</option>
                  {availableDecades.map((d) => (
                    <option key={d.label} value={d.label}>
                      {d.label} ({d.start} - {d.end})
                    </option>
                  ))}
                </select>
              </div>

              {/* Clear Filters */}
              {(selectedGenre || selectedDecade) && (
                <button
                  onClick={() => {
                    setSelectedGenre("");
                    setSelectedDecade("");
                  }}
                  className="self-end px-4 py-2 text-gold hover:text-gold-light transition-colors"
                >
                  مسح الفلاتر
                </button>
              )}
            </div>
          </div>

          {/* Results Count */}
          <p className="text-muted-foreground mb-6">
            عرض {filteredMovies.length} فيلم
          </p>

          {/* Movies Grid */}
          {isLoading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
                <div key={i} className="cinema-card animate-pulse">
                  <div className="aspect-[2/3] bg-muted" />
                  <div className="p-4">
                    <div className="h-5 bg-muted rounded w-3/4" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
              {filteredMovies.map((movie, idx) => (
                <MovieCard key={movie.id} movie={movie} index={idx} />
              ))}
            </div>
          )}

          {/* Empty State */}
          {!isLoading && filteredMovies.length === 0 && (
            <div className="text-center py-20">
              <p className="text-muted-foreground text-lg">
                لم يتم العثور على أفلام تطابق معايير البحث
              </p>
            </div>
          )}
        </div>
        </MembershipGate>
      </main>

      <Footer />
    </div>
  );
};

export default Movies;
