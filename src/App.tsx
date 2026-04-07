/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { Bot, Trophy, AlertCircle } from 'lucide-react';

export default function App() {
  const [status, setStatus] = useState<{ status: string; botConnected: boolean } | null>(null);
  const [topUsers, setTopUsers] = useState<{ id: string; points: number }[]>([]);

  useEffect(() => {
    fetch('/api/health')
      .then(res => res.json())
      .then(data => setStatus(data))
      .catch(console.error);

    fetch('/api/top')
      .then(res => res.json())
      .then(data => setTopUsers(data))
      .catch(console.error);
  }, []);

  return (
    <div className="min-h-screen bg-gray-900 text-white p-8 font-sans">
      <div className="max-w-3xl mx-auto space-y-8">
        <div className="text-center space-y-4">
          <div className="inline-flex items-center justify-center p-4 bg-indigo-500/10 rounded-full mb-4">
            <Bot className="w-12 h-12 text-indigo-400" />
          </div>
          <h1 className="text-4xl font-bold tracking-tight">Discord Points Bot</h1>
          <p className="text-gray-400 text-lg">
            Manage points, track activity, and compete on the leaderboard.
          </p>
        </div>

        <div className="bg-gray-800 rounded-2xl p-6 border border-gray-700">
          <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-blue-400" />
            Bot Status
          </h2>
          <div className="flex items-center gap-3">
            <div className={`w-3 h-3 rounded-full ${status?.botConnected ? 'bg-green-500' : 'bg-red-500'} animate-pulse`} />
            <span className="text-gray-300">
              {status?.botConnected ? 'Bot is online and connected to Discord' : 'Bot is offline (Check DISCORD_TOKEN in Secrets)'}
            </span>
          </div>
        </div>

        <div className="bg-gray-800 rounded-2xl p-6 border border-gray-700">
          <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
            <Trophy className="w-5 h-5 text-yellow-400" />
            Top Users
          </h2>
          
          {topUsers.length > 0 ? (
            <div className="space-y-3">
              {topUsers.map((user, index) => (
                <div key={user.id} className="flex items-center justify-between p-4 bg-gray-700/50 rounded-xl">
                  <div className="flex items-center gap-4">
                    <span className={`text-lg font-bold ${index === 0 ? 'text-yellow-400' : index === 1 ? 'text-gray-300' : index === 2 ? 'text-amber-600' : 'text-gray-500'}`}>
                      #{index + 1}
                    </span>
                    <span className="font-mono text-gray-300">{user.id}</span>
                  </div>
                  <div className="flex items-center gap-2 bg-gray-900 px-3 py-1 rounded-full">
                    <span className="font-bold text-indigo-400">{user.points}</span>
                    <span className="text-sm text-gray-500">points</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-gray-500">
              No users have points yet.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
