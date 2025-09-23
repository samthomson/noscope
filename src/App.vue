<template>
  <div class="container mx-auto py-10 px-4">
    <header class="text-center mb-10">
      <h1 class="text-4xl font-bold text-gray-800 mb-2">Nostr Blocked Users</h1>
      <p class="text-lg text-gray-600">Check who is blocked by any Nostr user</p>
    </header>

    <main class="max-w-3xl mx-auto">
      <section class="bg-white rounded-lg shadow-md p-6 mb-8">
        <h2 class="text-2xl font-semibold mb-4 text-gray-800">Enter User to Check</h2>
        <div class="flex flex-col sm:flex-row gap-4">
          <input
            v-model="npubInput"
            type="text"
            placeholder="Enter npub (e.g., npub1... or nprofile1... or address)"
            class="flex-1 border border-gray-300 rounded-md px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            @click="checkBlockedUsers"
            :disabled="isChecking"
            class="bg-blue-600 text-white font-medium py-2 px-6 rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50"
          >
            <span v-if="isChecking">Checking...</span>
            <span v-else>Check Blocked Users</span>
          </button>
        </div>
      </section>

      <section v-if="resultsVisible" class="bg-white rounded-lg shadow-md p-6">
        <h2 class="text-2xl font-semibold mb-4 text-gray-800">Blocked Users for {{ npubInput }}</h2>
        
        <div v-if="blockedUsers.length === 0">
          <p class="text-gray-500 text-center py-8">
            No blocked users found or the user doesn't have a block list.
          </p>
        </div>
        
        <div v-else class="space-y-4">
          <div v-for="(user, index) in blockedUsers" :key="index" class="flex items-center p-3 border border-gray-200 rounded-lg hover:shadow transition-shadow">
            <div class="w-10 h-10 rounded-full overflow-hidden mr-3">
              <img :src="`https://m.primal.net/${user.pubkey.slice(0, 16)}.png`" :alt="user.pubkey" class="w-full h-full object-cover">
            </div>
            <div class="flex-1">
              <div class="font-medium text-gray-800">{{ user.username || user.pubkey.slice(0, 16) }...</div>
              <div class="text-sm text-gray-500">
                <span class="inline-block bg-red-100 text-red-800 text-xs px-2 py-1 rounded-full mr-1">Blocked</span>
                <span>npub1{{ user.pubkey.slice(0, 16) }...</span>
              </div>
            </div>
            <button @click="viewUserProfile(user.pubkey)" class="bg-gray-200 hover:bg-gray-300 text-gray-700 px-3 py-1 rounded text-sm transition-colors">
              View Profile
            </button>
          </div>
        </div>
      </section>

      <section class="mt-8 text-center">
        <p class="text-gray-500">
          Powered by <a href="https://nostrify.org" class="text-blue-600 hover:underline">Nostrify</a>
        </p>
        <p class="text-gray-500 text-sm mt-2">
          <a href="https://soapbox.pub/mkstack" class="text-blue-600 hover:underline">Vibed with MKStack</a>
        </p>
      </section>
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted  from 'vue';

// UI state
const npubInput = ref<string>("");
const resultsVisible = ref<boolean>(false);
const isChecking = ref<boolean>(false);

// Data state
const blockedUsers = ref<Array<{
  pubkey: string;
  username?: string;
}>>([]);

// Check blocked users
const checkBlockedUsers = async () => {
  const npub = npubInput.value.trim();
  if (!npub) {
    alert('Please enter a valid npub');
    return;
  }

  // Clear previous results
  blockedUsers.value = [];
  resultsVisible.value = true;
  isChecking.value = true;

  try {
    // First, try to decode the NIP-19 identifier
    const decoded = window.nip19.decode(npub);
    let pubkey;
    
    switch (decoded.type) {
      case 'npub':
      case 'nprofile':
        pubkey = decoded.data;
        break;
      default:
        alert('Please enter a valid npub or nprofile');
        return;
    }

    // Query the user's profile (kind 0) to get their metadata
    const profile = await window.nostr.query([
      { 
        kinds: [0], 
        authors: [pubkey] 
      }
    ]);

    if (profile.length === 0) {
      // If no profile found, we can't get the block list
      return;
    }

    // Find the latest profile event
    const latestProfile = profile[0];

    // Check if the metadata has a 'blocked' tag
    const blockedTags = latestProfile.tags.filter(tag => tag[0] === 'blocked');
    
    if (blockedTags.length === 0) {
      return;
    }

    // Extract the blocked pubkeys
    const blockedPubkeys = blockedTags.map(tag => tag[1]);

    // Get user metadata for the blocked users
    const userMetadataQueries = blockedPubkeys.map(pubkey => ({
      kinds: [0],
      authors: [pubkey]
    ));

    // Query for each blocked user's metadata
    const results = await window.nostr.query(userMetadataQueries);

    // Process results to create the blockedUsers array
    blockedUsers.value = blockedPubkeys.map(pubkey => {
      const metadata = results.find(result => result.pubkey === pubkey);
      const profileData = metadata?.tags.find(tag => tag[0] === 'profile')?.[1];
      let username = '';
      
      try {
        // Try to parse JSON profile data
        if (profileData) {
          const profileObj = JSON.parse(profileData);
          if (profileObj.name) {
            username = profileObj.name;
          }
        }
       catch (e) {
        // If parsing fails, use the pubkey as fallback
        console.warn('Could not parse profile data', e);
      }
      
      return {
        pubkey,
        username: username || ''
      ;
    });
  
   catch (error) {
    console.error('Error checking blocked users:', error);
    alert('Error retrieving blocked users. Please try again.');
   finally {
    isChecking.value = false;
  }
};

// View profile function
const viewUserProfile = (pubkey: string) => {
  // This would typically navigate to a profile page
  // Here we'll just open a new tab with the profile
  window.open(`/profile/${pubkey}`, '_blank');
};

// Set up Nostr when component mounts
onMounted(() => {
  // Ensure Nostr is initialized
  if (!window.nostr) {
    alert('Nostr is not available. Please ensure your Nostr wallet is connected.');
  }
});
</script>

<style>
/* Add any custom styles here */
</style>