import { useParams, Link } from "react-router-dom";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ImageGallery from "@/components/ImageGallery";
import MovieCard from "@/components/MovieCard";
import ArticlesSection from "@/components/ArticlesSection";
import { useMovie, useMovies } from "@/hooks/useMovies";
import { Star, Clock, Calendar, User, Images, ArrowRight } from "lucide-react";
import SubscriptionGate from "@/components/SubscriptionGate";

const MovieDetail = () => {
  const { id } = useParams();
  const { data: movie, isLoading } = useMovie(id);
  const { data: allMovies = [] } = useMovies();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="pt-32 pb-20 container mx-auto px-4">
          <div className="animate-pulse">
            <div className="h-8 bg-muted rounded w-32 mb-8" />
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="aspect-[2/3] bg-muted rounded-xl" />
              <div className="lg:col-span-2 space-y-4">
                <div className="h-12 bg-muted rounded w-3/4" />
                <div className="h-6 bg-muted rounded w-1/2" />
                <div className="h-32 bg-muted rounded" />
              </div>
            </div>
          </div>
        </div>
        <Footer />
      </div>
    );
  }

  if (!movie) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-amiri font-bold text-foreground mb-4">
            الفيلم غير موجود
          </h1>
          <Link to="/movies" className="cinema-button">
            العودة للأفلام
          </Link>
        </div>
      </div>
    );
  }

  const relatedMovies = allMovies
    .filter((m) => m.id !== movie.id && m.genre?.some((g) => movie.genre?.includes(g)))
    .slice(0, 4);

  const galleryImages = movie.gallery?.map(g => g.image_url) || [];

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main>
        <SubscriptionGate>
          {/* Hero Section */}
          <section className="relative min-h-[70vh] flex items-end">
          <div className="absolute inset-0">
            <img
              src={movie.poster || "/placeholder.svg"}
              alt=""
              className="w-full h-full object-cover opacity-40"
              onError={(e) => {
                e.currentTarget.src = "/placeholder.svg";
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-background via-background/80 to-background/40" />
            <div className="absolute inset-0 bg-gradient-to-l from-background via-background/50 to-transparent" />
          </div>

          <div className="container mx-auto px-4 relative z-10 pb-12 pt-32">
            <Link
              to="/movies"
              className="inline-flex items-center gap-2 text-gold hover:text-gold-light transition-colors mb-6"
            >
              <ArrowRight className="w-5 h-5" />
              العودة للأفلام
            </Link>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Poster */}
              <div className="cinema-card overflow-hidden glow-gold">
                <img
                  src={movie.poster || "/placeholder.svg"}
                  alt={movie.title}
                  className="w-full aspect-[2/3] object-cover"
                  onError={(e) => {
                    e.currentTarget.src = "/placeholder.svg";
                  }}
                />
              </div>

              {/* Info */}
              <div className="lg:col-span-2">
                <h1 className="text-4xl md:text-6xl font-amiri font-bold text-gradient-gold mb-4">
                  {movie.title}
                </h1>

                <div className="flex flex-wrap items-center gap-4 mb-6">
                  {movie.rating && (
                    <div className="flex items-center gap-2 bg-gold/20 px-4 py-2 rounded-full">
                      <Star className="w-5 h-5 text-gold fill-gold" />
                      <span className="text-gold font-bold">{movie.rating}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Calendar className="w-5 h-5" />
                    <span>{movie.year}</span>
                  </div>
                  {movie.duration && (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Clock className="w-5 h-5" />
                      <span>{movie.duration} دقيقة</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 mb-6">
                  {movie.genre?.map((g) => (
                    <span
                      key={g}
                      className="bg-secondary text-foreground px-4 py-1 rounded-full text-sm"
                    >
                      {g}
                    </span>
                  ))}
                </div>

                {movie.synopsis && (
                  <p className="text-lg text-muted-foreground leading-relaxed mb-8">
                    {movie.synopsis}
                  </p>
                )}

                <div className="space-y-4 mb-8">
                  {movie.director && (
                    <div className="flex items-center gap-3">
                      <User className="w-5 h-5 text-gold" />
                      <span className="text-muted-foreground">المخرج:</span>
                      <span className="text-foreground font-medium">{movie.director}</span>
                    </div>
                  )}
                  {movie.cast && movie.cast.length > 0 && (
                    <div className="flex items-start gap-3">
                      <User className="w-5 h-5 text-gold mt-1" />
                      <span className="text-muted-foreground">البطولة:</span>
                      <span className="text-foreground">{movie.cast.join("، ")}</span>
                    </div>
                  )}
                </div>

                <a href="#album" className="cinema-button inline-flex items-center gap-2">
                  <Images className="w-5 h-5" />
                  مشاهدة الالبوم
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Image Gallery */}
        <div id="album">
          {galleryImages.length > 0 && (
            <ImageGallery images={galleryImages} title={movie.title} />
          )}

        </div>

        {/* Articles Section */}
        {movie.articles && movie.articles.length > 0 && (
          <ArticlesSection 
            articles={movie.articles} 
            title={`مقالات عن ${movie.title}`} 
          />
        )}

        {/* Related Movies */}
        {relatedMovies.length > 0 && (
          <section className="py-16">
            <div className="container mx-auto px-4">
              <h2 className="section-title">أفلام مشابهة</h2>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                {relatedMovies.map((m, idx) => (
                  <MovieCard key={m.id} movie={m} index={idx} />
                ))}
              </div>
            </div>
          </section>
        )}
        </SubscriptionGate>
      </main>

      <Footer />
    </div>
  );
};

export default MovieDetail;
