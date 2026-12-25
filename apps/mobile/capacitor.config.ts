import type { CapacitorConfig } from '@capacitor/cli'

export default {
  appId: 'app.buildup.client',
  appName: 'BUILDUP',
  webDir: '.output/public',
  plugins: {
    LocalNotifications: { smallIcon: 'ic_stat_buildup', iconColor: '#2443F5', presentationOptions: ['banner', 'sound', 'list'] },
    CapacitorSQLite: { iosDatabaseLocation: 'Library/CapacitorDatabase', iosIsEncryption: false, androidIsEncryption: false },
  },
} satisfies CapacitorConfig
