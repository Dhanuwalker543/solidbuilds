import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../core/auth/auth.service';
import { AdminApiService } from '../../../core/services/admin-api.service';
import { ToastService } from '../../../core/services/toast.service';
import { PaginationMeta, SupportTicketDetail, SupportTicketDto } from '../../../core/models/api.models';
import { AppIconComponent } from '../../../shared/components/app-icon.component';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-card.component';

@Component({
  selector: 'app-admin-support',
  standalone: true,
  imports: [DatePipe, FormsModule, AppIconComponent, SkeletonLoaderComponent],
  template: `
    <div class="space-y-7">
      <div>
        <span class="text-[11px] uppercase tracking-[0.2em] text-[#454849]">Concierge Operations</span>
        <h2 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#181A1B]">Issues &amp; Support Queries</h2>
      </div>

      <!-- Filter Bar -->
      <div class="glass-surface rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div class="relative flex-1 max-w-md">
          <app-icon name="search" [size]="15" customClass="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#454849]"></app-icon>
          <input [(ngModel)]="search" (ngModelChange)="page = 1; loadTickets()" type="text" placeholder="Search ticket #, subject, email..." class="glass-input !pl-10 !py-2" />
        </div>
        <div class="flex flex-wrap gap-2">
          <select [(ngModel)]="statusFilter" (ngModelChange)="page = 1; loadTickets()" class="glass-input !w-auto !py-2 text-xs">
            <option value="">All Statuses</option>
            @for (st of statuses; track st) { <option [value]="st">{{ st }}</option> }
          </select>
          <select [(ngModel)]="priorityFilter" (ngModelChange)="page = 1; loadTickets()" class="glass-input !w-auto !py-2 text-xs">
            <option value="">All Priorities</option>
            @for (pr of priorities; track pr) { <option [value]="pr">{{ pr }}</option> }
          </select>
        </div>
      </div>

      <div class="grid xl:grid-cols-12 gap-6 items-start">
        <!-- Ticket List -->
        <div class="xl:col-span-6 space-y-3">
          @if (loading()) {
            <app-skeleton-loader variant="table"></app-skeleton-loader>
          } @else {
            @for (t of tickets(); track t.id) {
              <button
                type="button"
                (click)="openTicket(t.id)"
                class="w-full text-left glass-card p-5 space-y-2 cursor-pointer"
                [class]="activeTicket()?.id === t.id ? 'border-[#181A1B] bg-white/90' : ''"
              >
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <span class="font-mono text-xs font-semibold text-[#181A1B]">{{ t.ticketNumber }}</span>
                    <span class="px-2 py-0.5 rounded-full text-[10px] border bg-[#E8E9E7] border-[#C5C8C7]">{{ t.category }}</span>
                  </div>
                  <div class="flex items-center gap-1.5">
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#252728] text-[#F4F4F1]">{{ t.priority }}</span>
                    <span class="px-2 py-0.5 rounded-full text-[10px] border border-[#C5C8C7] bg-white/70">{{ t.status }}</span>
                  </div>
                </div>
                <h3 class="text-sm font-semibold text-[#181A1B]">{{ t.subject }}</h3>
                <div class="flex justify-between text-[11px] text-[#454849]">
                  <span>{{ t.email }}</span>
                  <span class="font-mono">{{ t.createdAt | date:'mediumDate' }}</span>
                </div>
              </button>
            } @empty {
              <div class="glass-surface rounded-3xl p-8 text-center text-sm text-[#454849]">No tickets found.</div>
            }
          }
        </div>

        <!-- Conversation & Triage Workspace -->
        <div class="xl:col-span-6">
          @if (activeTicket(); as ticket) {
            <div class="glass-surface-strong rounded-3xl p-6 space-y-5 sticky top-20">
              <div class="flex items-start justify-between gap-4 border-b border-[#D9DADB] pb-4">
                <div>
                  <span class="font-mono text-xs text-[#454849]">{{ ticket.ticketNumber }} &middot; {{ ticket.category }}</span>
                  <h3 class="text-lg font-semibold text-[#181A1B] mt-0.5">{{ ticket.subject }}</h3>
                  <p class="text-xs text-[#454849] mt-0.5">
                    From {{ ticket.email }}
                    @if (ticket.applicationName) { &middot; App: <strong>{{ ticket.applicationName }}</strong> }
                  </p>
                </div>
              </div>

              <!-- Status / Priority / Assignment Controls -->
              <div class="grid sm:grid-cols-3 gap-3">
                <div>
                  <label class="block text-[10px] uppercase tracking-wider text-[#454849] mb-1">Status</label>
                  <select [ngModel]="ticket.status" (ngModelChange)="updateMeta(ticket.id, { status: $event })" class="glass-input !py-1.5 text-xs">
                    @for (st of statuses; track st) { <option [value]="st">{{ st }}</option> }
                  </select>
                </div>
                <div>
                  <label class="block text-[10px] uppercase tracking-wider text-[#454849] mb-1">Priority</label>
                  <select [ngModel]="ticket.priority" (ngModelChange)="updateMeta(ticket.id, { priority: $event })" class="glass-input !py-1.5 text-xs">
                    @for (pr of priorities; track pr) { <option [value]="pr">{{ pr }}</option> }
                  </select>
                </div>
                <div class="flex items-end">
                  <button
                    type="button"
                    (click)="assignToSelf(ticket.id)"
                    class="btn-pill-glass w-full !py-1.5 !text-xs"
                  >
                    {{ ticket.assignedToName ? 'Assigned: ' + ticket.assignedToName.split(' ')[0] : 'Assign to Me' }}
                  </button>
                </div>
              </div>

              <!-- Original Description & Attachment -->
              <div class="p-4 rounded-2xl bg-white/70 border border-[#D9DADB] text-xs leading-relaxed text-[#252728]">
                <p>{{ ticket.description }}</p>
                @if (ticket.attachmentUrl) {
                  <a [href]="ticket.attachmentUrl" target="_blank" class="inline-flex items-center gap-1.5 mt-2 underline font-medium">
                    <app-icon name="external-link" [size]="12"></app-icon>
                    <span>Attachment: {{ ticket.attachmentName || 'View File' }}</span>
                  </a>
                }
              </div>

              <!-- Conversation History -->
              <div class="space-y-2.5 max-h-64 overflow-y-auto">
                @for (rep of ticket.replies; track rep.id) {
                  <div
                    class="p-3.5 rounded-2xl text-xs border"
                    [class]="rep.isInternalNote
                      ? 'bg-[#E8E9E7] border-dashed border-[#454849] text-[#252728]'
                      : rep.authorRole === 'User'
                      ? 'bg-white/75 border-[#D9DADB]'
                      : 'bg-[#252728] text-[#F4F4F1] border-[#252728]'"
                  >
                    <div class="flex items-center justify-between mb-1 opacity-80">
                      <span class="font-semibold">
                        {{ rep.authorName }}
                        @if (rep.isInternalNote) { <span class="ml-1.5 px-1.5 py-0.5 rounded bg-[#181A1B] text-[#F4F4F1] text-[9px] uppercase">Internal Note</span> }
                      </span>
                      <span class="font-mono text-[10px]">{{ rep.createdAt | date:'short' }}</span>
                    </div>
                    <p class="leading-relaxed">{{ rep.message }}</p>
                  </div>
                }
              </div>

              <!-- Reply / Internal Note Box -->
              <div class="space-y-3 pt-2 border-t border-[#D9DADB]">
                <textarea [(ngModel)]="replyMessage" rows="3" placeholder="Write response to user or internal note..." class="glass-input"></textarea>
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <label class="flex items-center gap-2 text-xs text-[#252728] cursor-pointer">
                    <input type="checkbox" [(ngModel)]="isInternalNote" class="accent-[#181A1B]" />
                    <span>Save as Internal Staff Note (hidden from user)</span>
                  </label>
                  <button type="button" (click)="sendReply(ticket.id)" [disabled]="!replyMessage.trim()" class="btn-pill-primary !py-2 !px-5 !text-xs">
                    {{ isInternalNote ? 'Add Internal Note' : 'Send Reply' }}
                  </button>
                </div>
              </div>
            </div>
          } @else {
            <div class="glass-surface rounded-3xl p-12 text-center text-sm text-[#454849]">
              Select a ticket from the queue to inspect conversation history, assign priority, or respond.
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class AdminSupportComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly statuses = ['Open', 'In Progress', 'Waiting for Response', 'Resolved', 'Closed'];
  readonly priorities = ['Low', 'Medium', 'High', 'Critical'];

  readonly loading = signal(true);
  readonly tickets = signal<SupportTicketDto[]>([]);
  readonly pagination = signal<PaginationMeta | null>(null);
  readonly activeTicket = signal<SupportTicketDetail | null>(null);

  search = '';
  statusFilter = '';
  priorityFilter = '';
  page = 1;
  replyMessage = '';
  isInternalNote = false;

  ngOnInit(): void {
    this.loadTickets();
  }

  loadTickets(): void {
    this.loading.set(true);
    this.adminApi
      .getAllTickets({
        page: this.page,
        pageSize: 20,
        search: this.search,
        status: this.statusFilter,
        priority: this.priorityFilter,
      })
      .subscribe({
        next: (res) => {
          this.tickets.set(res.data ?? []);
          this.pagination.set(res.pagination ?? null);
          this.loading.set(false);
          if (!this.activeTicket() && res.data?.length) {
            this.openTicket(res.data[0].id);
          }
        },
        error: () => this.loading.set(false),
      });
  }

  openTicket(id: number): void {
    this.adminApi.getTicketDetail(id).subscribe({
      next: (res) => this.activeTicket.set(res.data),
    });
  }

  updateMeta(id: number, payload: { status?: string; priority?: string; assignedToUserId?: number }): void {
    this.adminApi.updateTicketStatus(id, payload).subscribe({
      next: (res) => {
        this.tickets.update((list) => list.map((t) => (t.id === id ? res.data : t)));
        this.activeTicket.update((t) =>
          t ? { ...t, status: res.data.status, priority: res.data.priority, assignedToName: res.data.assignedToName } : t
        );
        this.toast.success('Ticket updated');
      },
    });
  }

  assignToSelf(id: number): void {
    const adminId = this.auth.currentAdmin()?.id;
    if (adminId) this.updateMeta(id, { assignedToUserId: adminId });
  }

  sendReply(id: number): void {
    if (!this.replyMessage.trim()) return;
    this.adminApi.replyToTicket(id, this.replyMessage.trim(), this.isInternalNote).subscribe({
      next: (res) => {
        this.replyMessage = '';
        this.isInternalNote = false;
        this.activeTicket.update((t) => (t ? { ...t, replies: [...t.replies, res.data] } : t));
        this.toast.success('Posted to ticket thread');
      },
    });
  }
}
