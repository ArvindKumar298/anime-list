import { Star } from 'lucide-react';
import { STATUS_META, type ExternalMetadata, type WatchedAnime } from '../types/anime';
import { getPosterGradient, getTitleMonogram } from '../utils/animeRules';

interface PosterCardProps {
  anime: WatchedAnime;
  metadata?: ExternalMetadata;
  onOpen: (anime: WatchedAnime) => void;
}

export function PosterCard({ anime, metadata, onOpen }: PosterCardProps) {
  const statusInfo = STATUS_META[anime.status];

  return (
    <button
      type="button"
      className="poster-card minimal-card"
      onClick={() => onOpen(anime)}
      aria-label={`Open details for ${anime.title}`}
    >
      <div className="poster-media">
        {metadata?.coverImage ? (
          <img src={metadata.coverImage} alt={`${anime.title} poster`} loading="lazy" />
        ) : (
          <div className="poster-fallback" style={{ background: getPosterGradient(anime.title) }}>
            <span className="poster-monogram">{getTitleMonogram(anime.title)}</span>
          </div>
        )}

        {anime.rating && (
          <span className="poster-rating-floating" title={`Personal rating: ${anime.rating}`}>
            <Star size={10} fill="currentColor" />
            {anime.rating}
          </span>
        )}
      </div>

      <div className="poster-caption">
        <span
          className="status-dot"
          style={{ background: statusInfo.colorVar, marginTop: 6 }}
          title={statusInfo.shortLabel}
          aria-hidden="true"
        />
        <h3 className="poster-title">{anime.title}</h3>
      </div>
    </button>
  );
}
