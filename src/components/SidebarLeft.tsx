'use client';
import { useState } from 'react';
import { User, Search, Download } from 'lucide-react';

export default function SidebarLeft({ onGameSelected }: { onGameSelected: (pgn: string) => void }) {
  const [username, setUsername] = useState('');
  const [platform, setPlatform] = useState<'chesscom' | 'lichess'>('chesscom');
  const [games, setGames] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchGames = async () => {
    if (!username) return;
    setLoading(true);
    setGames([]);
    try {
      if (platform === 'chesscom') {
        // Fetch archives to find the latest month they actually played
        const archivesRes = await fetch(`https://api.chess.com/pub/player/${username}/games/archives`);
        const archivesData = await archivesRes.json();
        const latestArchiveUrl = archivesData.archives?.pop();
        
        if (!latestArchiveUrl) {
            setLoading(false);
            return;
        }

        const res = await fetch(latestArchiveUrl);
        const data = await res.json();
        setGames((data.games || []).reverse().slice(0, 15));
      } else {
        // Simple lichess fetch for recent 5 games (JSON format actually requires specific accept header, Lichess API limits)
        const res = await fetch(`https://lichess.org/api/games/user/${username}?max=5`, {
          headers: { 'Accept': 'application/x-ndjson' }
        });
        const text = await res.text();
        const parsed = text.split('\n').filter(Boolean).map(line => {
            try { return JSON.parse(line); } catch { return null; }
        }).filter(Boolean);
        
        // Maps nicely actually
        setGames(parsed.map((g: any) => ({
             pgn: g.pgn || g.moves || '',
             white: { username: g.players?.white?.user?.name || 'White' },
             black: { username: g.players?.black?.user?.name || 'Black' }
        })));
      }
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  return (
    <div className="glass-panel w-80 h-full p-6 flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <User className="text-red-500 neon-glow" size={28} />
        <h2 className="text-xl font-bold tracking-wider text-red-500 neon-text">IMPORT</h2>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
           <button onClick={() => setPlatform('chesscom')} className={`flex-1 py-1.5 rounded-md shadow-sm border text-sm font-semibold transition-colors ${platform === 'chesscom' ? 'border-red-500 text-red-400 bg-red-900/20 neon-glow' : 'border-gray-800 text-gray-500 hover:border-gray-600'}`}>Chess.com</button>
           <button onClick={() => setPlatform('lichess')} className={`flex-1 py-1.5 rounded-md shadow-sm border text-sm font-semibold transition-colors ${platform === 'lichess' ? 'border-red-500 text-red-400 bg-red-900/20 neon-glow' : 'border-gray-800 text-gray-500 hover:border-gray-600'}`}>Lichess</button>
        </div>
        
        <div className="relative">
          <input 
            value={username} 
            onChange={e => setUsername(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && fetchGames()}
            placeholder="Username..." 
            className="w-full bg-black/60 border border-gray-800 focus:border-red-500 rounded-md p-3 pl-10 text-gray-200 outline-none transition-colors"
          />
          <Search className="absolute left-3 top-3.5 text-gray-500" size={18}/>
        </div>
        
        <button onClick={fetchGames} className="w-full bg-red-900 hover:bg-red-700 text-white p-2.5 rounded-md font-bold tracking-wide transition-colors neon-glow shadow-lg drop-shadow-lg">
          {loading ? 'Fetching...' : 'Fetch Recent'}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto pr-2 mt-2 space-y-3 custom-scrollbar">
        {games.map((g, i) => (
           <div key={i} className="p-3 bg-black/50 border border-red-900/20 rounded-lg cursor-pointer hover:border-red-500 hover:bg-red-900/20 transition-all hover:scale-[1.02] transform" onClick={() => onGameSelected(g.pgn)}>
              <div className="text-sm text-gray-300 font-bold mb-1 line-clamp-1">{g.white?.username || 'White'}</div>
              <div className="text-xs text-red-500 font-semibold mb-1">vs</div>
              <div className="text-sm text-gray-300 font-bold line-clamp-1">{g.black?.username || 'Black'}</div>
              <div className="mt-2 text-[10px] text-gray-600 uppercase tracking-widest font-mono">Match {i + 1}</div>
           </div>
        ))}
        {games.length === 0 && !loading && <div className="text-center text-sm text-gray-600 mt-10">No games loaded.</div>}
      </div>
    </div>
  );
}
