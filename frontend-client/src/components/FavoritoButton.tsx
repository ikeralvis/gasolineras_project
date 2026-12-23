import { useState } from 'react';
import { FaHeart, FaRegHeart } from 'react-icons/fa';
import { useFavorites } from '../hooks/useFavorites';

interface FavoritoButtonProps {
  ideess: string;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  className?: string;
}

export default function FavoritoButton({
  ideess,
  size = 'md',
  showLabel = false,
  className = ''
}: FavoritoButtonProps) {
  const { esFavorito, toggleFavorito } = useFavorites();
  const [loading, setLoading] = useState(false);

  const isFav = esFavorito(ideess);

  const sizeClasses = {
    sm: 'text-sm p-1.5',
    md: 'text-base p-2',
    lg: 'text-lg p-3',
  };

  const iconSizes = {
    sm: 14,
    md: 18,
    lg: 22,
  };

  const handleClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    setLoading(true);
    try {
      await toggleFavorito(ideess);
    } catch (error) {
      console.error('Error al cambiar favorito:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative inline-block">
      <div className="flex items-center gap-2">
        <button
          onClick={handleClick}
          disabled={loading}
          className={`
            ${sizeClasses[size]}
            ${isFav
              ? 'text-red-500 hover:text-red-600'
              : 'text-fg-muted hover:text-red-500'
            }
            transition-all duration-200
            disabled:opacity-50
            disabled:cursor-not-allowed
            hover:scale-110
            active:scale-95
            rounded-full
            ${className}
          `}
          title={isFav ? 'Quitar de favoritos' : 'Añadir a favoritos'}
        >
          {loading ? (
            <div className={`animate-spin rounded-full border-2 border-line-strong border-t-red-500 w-${iconSizes[size]} h-${iconSizes[size]}`} />
          ) : (
            <>
              {isFav ? (
                <FaHeart size={iconSizes[size]} />
              ) : (
                <FaRegHeart size={iconSizes[size]} />
              )}
            </>
          )}
        </button>

        {showLabel && !loading && (
          <span className="text-sm font-medium text-fg-muted">
            {isFav ? 'Favorito' : 'Guardar'}
          </span>
        )}
      </div>
    </div>
  );
}
