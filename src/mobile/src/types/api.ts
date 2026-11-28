export type ContractType = 'RENTAL' | 'EMPLOYMENT' | 'GENERAL';

export type UserRole =
  | 'TENANT'
  | 'LANDLORD'
  | 'EMPLOYEE'
  | 'EMPLOYER'
  | 'SIGNER';

export type RiskSeverity = 'CRITICAL' | 'WARNING' | 'SAFE';

export interface UserProfileDto {
  id: string;
  email: string;
  remainingCredits: number;
}

export interface AuthResponseDto {
  token: string;
  user: UserProfileDto;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
}

export interface RiskFindingDto {
  id: string;
  severity: RiskSeverity;
  category: string;
  title: string;
  quotedClause: string;
  explanation: string;
  suggestedAction: string | null;
}

export interface AnalysisSummaryDto {
  id: string;
  title: string;
  contractType: ContractType;
  userRole: UserRole;
  riskScore: number;
  maskedPiiCount: number;
  pageCount: number;
  createdAt: string;
}

export interface PaginatedAnalysesDto {
  items: AnalysisSummaryDto[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface AnalysisDetailDto {
  id: string;
  title: string;
  contractType: ContractType;
  userRole: UserRole;
  riskScore: number;
  summary: string;
  maskedPiiCount: number;
  pageCount: number;
  disclaimer: string;
  createdAt: string;
  findings: RiskFindingDto[];
}

export interface CreateAnalysisResponseDto extends AnalysisDetailDto {
  remainingCredits: number;
}

export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  errors?: Record<string, string[]>;
}

export interface UploadFileInput {
  uri: string;
  name: string;
  mimeType: string;
  size?: number;
}

export interface CreateAnalysisPayload {
  files: UploadFileInput[];
  title?: string;
  contractType: ContractType;
  userRole: UserRole;
}
