import { useState } from 'react';
import { useSeoMeta } from '@unhead/react';
import { nip19 } from 'nostr-tools';
import { useQuery } from '@tanstack/react-query';
import { useNostr } from '@/hooks/useNostr';
import { useAuthor } from '@/hooks/useAuthor';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertCircle, Users } from 'lucide-react';
import { genUserName } from '@/lib/genUserName';
import type { NostrEvent } from '@nostrify/nostrify';

const Index = () => {
  useSeoMeta({
    title: 'Nostr Block Watch - Check Who Is Blocked',
    description: 'Check who is blocked by any Nostr user. Enter an npub to see their block lists.',
  });

  const [npubInput, setNpubInput] = useState('');
  const [targetPubkey, setTargetPubkey] = useState<string | null>(null);
  const { nostr } = useNostr();

  // Query for mute lists (kind 10000)
  const { data: muteEvents, isLoading: isLoadingMutes, error: muteError } = useQuery({
    queryKey: ['mutes', targetPubkey],
    queryFn: async ({ signal }) => {
      if (!targetPubkey) return [];

      const events = await nostr.query([
        {
          kinds: [10000],
          authors: [targetPubkey],
          limit: 10
        }
      ], {
        signal: AbortSignal.any([signal, AbortSignal.timeout(5000)])
      });

      return events.sort((a, b) => b.created_at - a.created_at);
    },
    enabled: !!targetPubkey,
  });

  // Get the latest mute list
  const latestMuteList = muteEvents?.[0];

  // Extract blocked pubkeys from p tags
  const blockedPubkeys = latestMuteList?.tags
    .filter(tag => tag[0] === 'p')
    .map(tag => tag[1])
    .filter(Boolean) || [];

  const handleSubmit = () => {
    if (!npubInput.trim()) return;

    try {
      const decoded = nip19.decode(npubInput.trim());

      let pubkey: string;
      if (decoded.type === 'npub') {
        pubkey = decoded.data;
      } else if (decoded.type === 'nprofile') {
        pubkey = decoded.data.pubkey;
      } else {
        throw new Error('Please enter a valid npub or nprofile');
      }

      setTargetPubkey(pubkey);
    } catch (error) {
      alert('Invalid npub format. Please enter a valid npub or nprofile.');
    }
  };

  const reset = () => {
    setNpubInput('');
    setTargetPubkey(null);
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto py-8 px-4">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold mb-2 flex items-center justify-center gap-2">
            <Users className="h-8 w-8" />
            Nostr Block Watch
          </h1>
          <p className="text-lg text-muted-foreground">
            Check who is blocked by any Nostr user
          </p>
        </div>

        {/* Input Form */}
        <Card className="max-w-2xl mx-auto mb-8">
          <CardHeader>
            <CardTitle>Enter User to Check</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex gap-4">
              <Input
                type="text"
                placeholder="Enter npub or nprofile..."
                value={npubInput}
                onChange={(e) => setNpubInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && npubInput.trim()) {
                    handleSubmit();
                  }
                }}
                className="flex-1"
              />
              <Button
                onClick={handleSubmit}
                disabled={!npubInput.trim()}
              >
                Check Blocks
              </Button>
              {targetPubkey && (
                <Button type="button" variant="outline" onClick={reset}>
                  Reset
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Results */}
        {targetPubkey && (
          <div className="max-w-4xl mx-auto">
            <UserProfile pubkey={targetPubkey} />

            <Card className="mt-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertCircle className="h-5 w-5" />
                  Blocked Users
                  {blockedPubkeys.length > 0 && (
                    <Badge variant="secondary">{blockedPubkeys.length}</Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {isLoadingMutes ? (
                  <BlockedUsersLoading />
                ) : muteError ? (
                  <div className="text-center py-8">
                    <p className="text-muted-foreground">
                      Error loading block list. Please try again.
                    </p>
                  </div>
                ) : blockedPubkeys.length === 0 ? (
                  <div className="text-center py-8">
                    <p className="text-muted-foreground">
                      No blocked users found or the user doesn't have a public block list.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {blockedPubkeys.map((pubkey) => (
                      <BlockedUserCard key={pubkey} pubkey={pubkey} />
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* Footer */}
        <div className="text-center mt-12 text-sm text-muted-foreground space-y-2">
          <p>
            This app checks public mute lists (NIP-51). Some users may have private block lists.
          </p>
          <p>
            <a href="https://soapbox.pub/mkstack" className="text-primary hover:underline">
              Vibed with MKStack
            </a>
          </p>
        </div>
      </div>
    </div>
  );
};

// User Profile Component
function UserProfile({ pubkey }: { pubkey: string }) {
  const author = useAuthor(pubkey);
  const metadata = author.data?.metadata;

  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex items-center gap-4">
          <Avatar className="h-16 w-16">
            <AvatarImage src={metadata?.picture} />
            <AvatarFallback>
              {(metadata?.name || genUserName(pubkey)).slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1">
            <h3 className="text-xl font-semibold">
              {metadata?.display_name || metadata?.name || genUserName(pubkey)}
            </h3>
            <p className="text-sm text-muted-foreground">
              {nip19.npubEncode(pubkey)}
            </p>
            {metadata?.about && (
              <p className="text-sm mt-2 text-muted-foreground line-clamp-2">
                {metadata.about}
              </p>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// Blocked User Card Component
function BlockedUserCard({ pubkey }: { pubkey: string }) {
  const author = useAuthor(pubkey);
  const metadata = author.data?.metadata;
  const displayName = metadata?.display_name || metadata?.name || genUserName(pubkey);

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-4">
          <Avatar className="h-12 w-12">
            <AvatarImage src={metadata?.picture} />
            <AvatarFallback>
              {displayName.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <h4 className="font-medium">{displayName}</h4>
              <Badge variant="destructive" className="text-xs">
                Blocked
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {nip19.npubEncode(pubkey)}
            </p>
            {metadata?.about && (
              <p className="text-xs mt-1 text-muted-foreground line-clamp-1">
                {metadata.about}
              </p>
            )}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.open(`/${nip19.npubEncode(pubkey)}`, '_blank')}
          >
            View Profile
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// Loading Component
function BlockedUsersLoading() {
  return (
    <div className="space-y-4">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 p-4 border rounded-lg">
          <Skeleton className="h-12 w-12 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-48" />
          </div>
          <Skeleton className="h-8 w-20" />
        </div>
      ))}
    </div>
  );
}

export default Index;
