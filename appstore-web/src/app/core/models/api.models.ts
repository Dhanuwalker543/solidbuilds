export interface PaginationMeta {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  pagination?: PaginationMeta;
  errors?: string[];
  timestamp: string;
}

export interface UserProfile {
  id: number;
  fullName: string;
  email: string;
  dateOfBirth: string;
  age: number;
  phoneNumber: string;
  country: string;
  state: string;
  city: string;
  profilePictureUrl?: string;
  isEmailVerified: boolean;
  isActive: boolean;
  createdAt: string;
  lastLoginAt?: string;
  roles: string[];
}

export interface AuthResponse {
  token: string;
  expiresAt: string;
  user: UserProfile;
  verificationTokenPreview?: string;
}

export interface AdminOtpChallengeResponse {
  otpRequired: boolean;
  email: string;
  message: string;
  expiresAt: string;
  emailDeliveredViaSmtp: boolean;
  otpPreview?: string;
  auth?: AuthResponse;
}

export interface TokenDispatchResponse {
  message: string;
  tokenPreview?: string;
}

export interface CategoryDto {
  id: number;
  name: string;
  slug: string;
  description: string;
  icon: string;
  imageUrl?: string;
  displayOrder: number;
  isActive: boolean;
  createdAt: string;
  applicationCount: number;
  totalDownloads: number;
}

export interface ApplicationSummary {
  id: number;
  name: string;
  slug: string;
  logoUrl: string;
  bannerUrl?: string;
  shortDescription: string;
  categoryId: number;
  categoryName: string;
  currentVersion: string;
  releaseDate: string;
  applicationSize: string;
  supportedPlatforms: string[];
  developerName: string;
  publishMethod: 'FileUpload' | 'ExternalUrl' | string;
  modTag?: string | null;
  status: 'Draft' | 'Pending' | 'Published' | 'Unpublished' | 'Rejected' | string;
  isFeatured: boolean;
  isTrending: boolean;
  isRecommended: boolean;
  isActive: boolean;
  totalDownloads: number;
  averageRating: number;
  reviewCount: number;
  createdAt: string;
}

export interface ApplicationScreenshot {
  id: number;
  imageUrl: string;
  caption?: string;
  displayOrder: number;
}

export interface ApplicationVersion {
  id: number;
  versionNumber: string;
  releaseNotes: string;
  releaseDate: string;
  applicationSize: string;
  externalDownloadUrl?: string;
  fileName?: string;
  sha256Hash?: string;
  isCurrent: boolean;
}

export interface ApplicationFileInfo {
  id: number;
  originalFileName: string;
  contentType: string;
  fileExtension: string;
  fileSizeBytes: number;
  sha256Hash: string;
  createdAt: string;
}

export interface ApplicationDetail extends ApplicationSummary {
  fullDescription: string;
  sizeBytes: number;
  minimumRequirements: string;
  applicationWebsite?: string;
  privacyPolicyUrl?: string;
  externalDownloadUrl?: string;
  modDescription?: string | null;
  approvedAt?: string;
  screenshots: ApplicationScreenshot[];
  versions: ApplicationVersion[];
  currentFile?: ApplicationFileInfo;
  relatedApplications: ApplicationSummary[];
}

export interface DownloadResponse {
  applicationId: number;
  applicationName: string;
  version: string;
  downloadUrl: string;
  isExternal: boolean;
  fileName?: string;
  sha256Hash?: string;
  totalDownloads: number;
  downloadedAt: string;
}

export interface ReviewDto {
  id: number;
  applicationId: number;
  applicationName: string;
  applicationLogoUrl?: string;
  userId: number;
  userName: string;
  userAvatarUrl?: string;
  rating: number;
  title?: string;
  content: string;
  status: string;
  isReported: boolean;
  reportCount: number;
  reportReason?: string;
  moderationNotes?: string;
  createdAt: string;
  moderatedAt?: string;
}

export interface RatingDistributionItem {
  stars: number;
  count: number;
  percentage: number;
}

export interface ApplicationRatingBreakdown {
  applicationId: number;
  applicationName: string;
  averageRating: number;
  totalReviews: number;
  distribution: RatingDistributionItem[];
}

export interface AdminUserListItem {
  id: number;
  fullName: string;
  email: string;
  age: number;
  phoneNumber: string;
  country: string;
  state: string;
  city: string;
  profilePictureUrl?: string;
  createdAt: string;
  lastLoginAt?: string;
  isActive: boolean;
  isEmailVerified: boolean;
  roles: string[];
  totalDownloads: number;
  totalReviews: number;
  totalTickets: number;
}

export interface UserLoginHistoryItem {
  id: number;
  loginType: string;
  ipAddress: string;
  browser: string;
  operatingSystem: string;
  device: string;
  approximateLocation: string;
  success: boolean;
  failureReason?: string;
  loggedInAt: string;
}

export interface UserDownloadItem {
  id: number;
  applicationId: number;
  applicationName: string;
  logoUrl?: string;
  version: string;
  platform?: string;
  downloadedAt: string;
}

export interface AdminUserDetail extends AdminUserListItem {
  dateOfBirth: string;
  registrationIp?: string;
  lastLoginIp?: string;
  lastLoginLocation?: string;
  lastLoginDevice?: string;
  lastLoginBrowser?: string;
  lastLoginOs?: string;
  privacyDisclosure: string;
  loginHistory: UserLoginHistoryItem[];
  downloadHistory: UserDownloadItem[];
  reviews: ReviewDto[];
  supportTickets: SupportTicketDto[];
}

export interface SupportTicketDto {
  id: number;
  ticketNumber: string;
  userId?: number;
  userName?: string;
  email: string;
  subject: string;
  category: string;
  description: string;
  applicationId?: number;
  applicationName?: string;
  attachmentUrl?: string;
  attachmentName?: string;
  status: string;
  priority: string;
  assignedToUserId?: number;
  assignedToName?: string;
  replyCount: number;
  createdAt: string;
  updatedAt?: string;
  resolvedAt?: string;
}

export interface SupportTicketReplyDto {
  id: number;
  supportTicketId: number;
  authorUserId?: number;
  authorName: string;
  authorRole: string;
  message: string;
  isInternalNote: boolean;
  attachmentUrl?: string;
  createdAt: string;
}

export interface SupportTicketDetail extends SupportTicketDto {
  replies: SupportTicketReplyDto[];
}

export interface KpiMetric {
  key: string;
  label: string;
  value: number;
  growthPercent: number;
  trendDirection: 'up' | 'down' | string;
  subtitle: string;
}

export interface TimeSeriesPoint {
  label: string;
  value: number;
  secondaryValue: number;
}

export interface CategoryDownloadStat {
  categoryId: number;
  categoryName: string;
  appCount: number;
  totalDownloads: number;
  sharePercent: number;
}

export interface RankedApp {
  rank: number;
  applicationId: number;
  name: string;
  logoUrl: string;
  categoryName: string;
  version: string;
  totalDownloads: number;
  averageRating: number;
  downloadTrendPercent: number;
}

export interface BreakdownItem {
  label: string;
  count: number;
  percentage: number;
}

export interface TrafficAnalytics {
  countries: BreakdownItem[];
  cities: BreakdownItem[];
  operatingSystems: BreakdownItem[];
  browsers: BreakdownItem[];
  devices: BreakdownItem[];
  approximateLocations: BreakdownItem[];
}

export interface ActivityFeedItem {
  type: string;
  title: string;
  description: string;
  actor: string;
  occurredAt: string;
  isSampleData: boolean;
}

export interface DashboardAnalytics {
  dataScope: 'all' | 'live' | 'sample' | string;
  sampleRecordCount: number;
  liveRecordCount: number;
  kpis: KpiMetric[];
  visitSeries: TimeSeriesPoint[];
  downloadSeries: TimeSeriesPoint[];
  registrationSeries: TimeSeriesPoint[];
  categoryDownloads: CategoryDownloadStat[];
  mostDownloaded: RankedApp[];
  leastDownloaded: RankedApp[];
  activeUsersCount: number;
  inactiveUsersCount: number;
  traffic: TrafficAnalytics;
  recentActivities: ActivityFeedItem[];
}

export interface ReportColumn {
  key: string;
  header: string;
}

export interface ReportData {
  reportType: string;
  title: string;
  subtitle: string;
  generatedAt: string;
  columns: ReportColumn[];
  rows: Record<string, unknown>[];
  chartSeries: TimeSeriesPoint[];
}

export interface CoffeeSettings {
  upiId: string;
  payeeName: string;
  qrCodeImageUrl?: string;
  suggestedAmounts: number[];
  paymentInstructions: string;
  thankYouMessage: string;
}

export interface CoffeeDonation {
  id: number;
  donorName: string;
  donorEmail?: string;
  amountInr: number;
  upiIdUsed: string;
  upiTransactionRef?: string;
  message?: string;
  verificationStatus: 'PendingVerification' | 'Verified' | 'Rejected' | string;
  createdAt: string;
  verifiedAt?: string;
  isSampleData: boolean;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type: string;
  actionUrl?: string;
  isRead: boolean;
  createdAt: string;
}

export interface PlatformSettings {
  platformName: string;
  tagline: string;
  supportEmail: string;
  privacyDisclosure: string;
  requireReviewApproval: boolean;
  allowPublicRegistration: boolean;
}

export interface AdminAuthSmtpSettings {
  adminOtpEnabled: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpEnableSsl: boolean;
  smtpUsername: string;
  smtpFromEmail: string;
  smtpFromName: string;
  hasSmtpPassword: boolean;
}

export interface UpdateAdminAuthSmtpSettings {
  adminOtpEnabled: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpEnableSsl: boolean;
  smtpUsername: string;
  smtpPassword?: string;
  smtpFromEmail: string;
  smtpFromName: string;
}

export interface TestSmtpResult {
  sent: boolean;
  message: string;
}

export interface SecurityEventItem {
  id: number;
  eventType: string;
  severity: 'Low' | 'Medium' | 'High' | 'Critical' | string;
  riskScore: number;
  actionTaken: 'Monitored' | 'Challenged' | 'RateLimited' | 'Blocked' | 'Verified' | string;
  ipAddress: string;
  location: string;
  userAgent: string;
  requestMethod: string;
  requestPath: string;
  userId?: number;
  targetEmail?: string;
  signals: string[];
  details: string;
  status: 'Open' | 'Investigating' | 'Resolved' | 'FalsePositive' | string;
  detectedAt: string;
  resolvedAt?: string;
  isSampleData: boolean;
}

export interface BlockedIpRule {
  id: number;
  ipAddress: string;
  reason: string;
  severity: string;
  blockedAt: string;
  expiresAt?: string;
  isActive: boolean;
  hitCount: number;
  lastHitAt?: string;
}

export interface BotDetectorSettings {
  enabled: boolean;
  autoBlockOnCritical: boolean;
  challengeEnabled: boolean;
  failedLoginThreshold: number;
  maxRequestsPerMinute: number;
}

export interface SuspiciousIpSummary {
  ipAddress: string;
  location: string;
  eventCount: number;
  maxRiskScore: number;
  lastSeenAt: string;
  isCurrentlyBlocked: boolean;
}

export interface SecurityOverview {
  totalEvents: number;
  detectionsLast24Hours: number;
  blockedRequestsCount: number;
  challengedCount: number;
  openCriticalHighCount: number;
  activeBlockedIpsCount: number;
  settings: BotDetectorSettings;
  byEventType: BreakdownItem[];
  bySeverity: BreakdownItem[];
  trendSeries: TimeSeriesPoint[];
  topSuspiciousIps: SuspiciousIpSummary[];
}

export interface BotChallengePayload {
  challengeToken: string;
  prompt: string;
}

export interface BotChallengeVerified {
  passToken: string;
  expiresAt: string;
}

export interface TelegramConfig {
  botTokenMasked: string;
  hasBotToken: boolean;
  botUsername: string;
  sourceGroupId: string;
  notifyInSourceGroup: boolean;
  edgeWebhookUrl: string;
  webhookUrl: string;
  webhookSecretConfigured: boolean;
  webhookActive: boolean;
  lastWebhookAt?: string;
  lastWebhookError?: string;
}

export interface UpdateTelegramConfigRequest {
  botToken?: string;
  botUsername?: string;
  sourceGroupId?: string;
  clearBotToken?: boolean;
  notifyInSourceGroup: boolean;
  edgeWebhookUrl?: string;
}

export interface TelegramSourceFile {
  id: number;
  telegramChatId: string;
  telegramMessageId: number;
  telegramFileId: string;
  telegramFileUniqueId: string;
  fileName: string;
  mimeType?: string;
  fileSizeBytes: number;
  formattedSize: string;
  caption?: string;
  uploadedBy?: string;
  applicationId?: number;
  applicationName?: string;
  applicationSlug?: string;
  applicationVersion?: string;
  encryptedToken: string;
  botDeepLink: string;
  iconUrl?: string | null;
  hasTelegramThumbnail?: boolean;
  canExtractViaBotApi?: boolean;
  downloadCount: number;
  lastDownloadedAt?: string;
  isActive: boolean;
  createdAt: string;
}

export interface TelegramDiscoveredChat {
  chatId: string;
  title: string;
  chatType: string;
}

export interface TelegramSyncResult {
  importedCount: number;
  updatedCount: number;
  skippedCount: number;
  discoveredChats: TelegramDiscoveredChat[];
  message: string;
}

export interface TelegramBotTestResult {
  ok: boolean;
  botUsername: string;
  botFirstName: string;
  canReadAllGroupMessages?: boolean;
  message: string;
}

export interface TelegramWebhookStatusResult {
  ok: boolean;
  webhookUrl: string;
  pendingUpdateCount: number;
  lastErrorMessage?: string;
  message: string;
}

