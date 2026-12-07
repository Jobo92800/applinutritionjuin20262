import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import MessageModal from './MessageModal';
import { useData } from '../contexts/DataContext';
import { useAuth } from '../contexts/AuthContext';

export default function FloatingMessageButton() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { messages } = useData();
  const { user } = useAuth();

  const seenKey = user ? `lastSeenMsgResponse_${user.id}` : '';

  const getLastSeen = () => {
    if (!seenKey) return 0;
    try {
      return Number(localStorage.getItem(seenKey)) || 0;
    } catch {
      return 0;
    }
  };

  const hasUnreadNotifications = () => {
    if (!user) return false;

    if (user.role === 'admin') {
      return messages.some(msg => msg.status === 'new');
    } else {
      const lastSeen = getLastSeen();
      return messages.some(msg =>
        msg.userId === user.id &&
        msg.adminResponse &&
        msg.respondedAt &&
        new Date(msg.respondedAt).getTime() > lastSeen
      );
    }
  };

  const openModal = () => {
    setIsModalOpen(true);
    // Marquer les réponses actuelles comme lues pour les utilisateurs.
    if (user && user.role !== 'admin' && seenKey) {
      try {
        const latest = messages
          .filter(m => m.userId === user.id && m.respondedAt)
          .reduce((max, m) => Math.max(max, new Date(m.respondedAt as string).getTime()), 0);
        localStorage.setItem(seenKey, String(latest || Date.now()));
      } catch {
        // ignore
      }
    }
  };

  const showBadge = hasUnreadNotifications();

  return (
    <>
      <button
        onClick={openModal}
        data-visite="bouton-message"
        className="fixed bottom-6 right-6 bg-marine-700 text-white p-4 rounded-full shadow-carte hover:bg-marine-800 transition-colors duration-200 z-40 group"
        aria-label="Envoyer un message"
      >
        <MessageCircle className="w-6 h-6" />
        {showBadge && (
          <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center font-bold animate-pulse">
            !
          </span>
        )}
        <div className="absolute right-full mr-3 top-1/2 -translate-y-1/2 bg-gray-800 text-white px-3 py-2 rounded-lg text-sm whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
          Besoin d'aide ?
          <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-full border-8 border-transparent border-l-gray-800"></div>
        </div>
      </button>

      <MessageModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />
    </>
  );
}
