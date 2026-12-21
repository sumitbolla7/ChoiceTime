import { Link } from 'react-router-dom';
import { handleImageError, getLiveImageUrl } from '../../utils/imageFallback';

const RAKSHA_BANDAN_IMAGE = 'https://ik.imagekit.io/sumitchoicetime/raksha-bandan-sale.jpeg';

const RakshabandanSale = () => (
  <div className="relative w-full overflow-hidden bg-brown-50">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 py-4 md:py-6">
      <Link to="/" className="block rounded-lg overflow-hidden shadow-md hover:shadow-lg transition-shadow">
        <img
          src={getLiveImageUrl(RAKSHA_BANDAN_IMAGE)}
          alt="Raksha Bandan Sale"
          className="w-full h-auto object-cover block select-none"
          style={{ maxHeight: '300px' }}
          draggable={false}
          loading="lazy"
          decoding="async"
          onError={(e) => handleImageError(e, 1200, 300)}
        />
      </Link>
    </div>
  </div>
);

export default RakshabandanSale;
