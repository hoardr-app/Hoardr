import type { LinkingOptions } from '@react-navigation/native';
import type { RootStackParamList } from './RootNavigator';

// Needed for shareable collection links, trade invites, and push-notification
// routing (see docs/FRONTEND_PLAN.md §1.7).
export const linking: LinkingOptions<RootStackParamList> = {
  prefixes: ['hoardr://'],
  config: {
    screens: {
      Main: {
        screens: {
          Feed: 'feed',
          Discover: 'discover',
          Collection: 'collection',
          Trades: 'trades',
          Profile: 'profile',
        },
      },
      CollectionForm: 'collections/new',
      CollectionDetail: 'collections/:collectionId',
      ItemDetail: 'items/:itemId',
      UserProfile: 'users/:userId',
      PostDetail: 'posts/:postId',
      Notifications: 'notifications',
      Auth: {
        screens: {
          Login: 'login',
          Signup: 'signup',
        },
      },
    },
  },
};
