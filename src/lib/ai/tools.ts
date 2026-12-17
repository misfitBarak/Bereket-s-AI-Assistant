import { db } from "../db";
import {
  getTaskMetrics,
  getDepartmentWorkload,
  createTaskSafe,
  checkTaskDuplicate,
  resolveDateDetailed,
  resolveDateWithAnchor,
} from "../services/taskService";
import {
  listCalendarEvents,
  createCalendarEvent,
  deleteCalendarEvents,
  getCalendarStatus,
} from "../services/googleCalendarService";

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, any>;
    required?: string[];
  };
}

export const AI_TOOLS: ToolDefinition[] = [
  {
    name: "get_growth_and_accomplishments",
    description: "Retrieve recent accomplishments, deliverable breakthroughs, milestones, and what changed across workspaces.",
    parameters: {
      type: "object",
      properties: {
        category: {
          type: "string",
          enum: ["all", "abbay_tv", "personal_projects", "career"],
          description: "Optional category filter",
        },
      },
    },
  },
  {
    name: "record_accomplishment",
    description: "Record a major accomplishment, milestone breakthrough, or progress update.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Title of the accomplishment" },
        description: { type: "string", description: "Context or reflection" },
        category: {
          type: "string",
          enum: ["abbay_tv", "personal_projects", "career"],
          description: "Sector/category",
        },
        type: {
          type: "string",
          enum: ["milestone", "deliverable", "revenue", "breakthrough"],
        },
        metric: { type: "string", description: "Outcome or numeric metric" },
        impact: {
          type: "string",
          enum: ["medium", "high", "major", "breakthrough"],
        },
      },
      required: ["title"],
    },
  },
  {
    name: "get_schedule_overview",
    description: "Get today's tasks, tomorrow's tasks, recurring tasks, and Google Calendar events in one unified schedule summary.",
    parameters: {
      type: "object",
      properties: {
        includeCalendar: {
          type: "boolean",
          description: "Whether to include Google Calendar events (default true).",
        },
      },
    },
  },
  {
    name: "get_calendar_events",
    description: "Read upcoming events from the connected Google Calendar for today, tomorrow, or the next several days.",
    parameters: {
      type: "object",
      properties: {
        daysAhead: {
          type: "number",
          description: "How many days ahead to fetch (1 for today only, 2 for today + tomorrow, 7 for week). Default 7.",
        },
      },
    },
  },
  {
    name: "create_calendar_event",
    description: "Add a new event, meeting, time block, or reminder to the user's Google Calendar. ONLY use this when the user explicitly asks to add or schedule something on Google Calendar.",
    parameters: {
      type: "object",
      properties: {
        summary: { type: "string", description: "Title of the Google Calendar event" },
        startTime: { type: "string", description: "Start time in ISO 8601 format (e.g. 2026-12-13T10:00:00) or YYYY-MM-DD for all-day" },
        endTime: { type: "string", description: "Optional end time in ISO 8601 format (defaults to 1 hour after start)" },
        description: { type: "string", description: "Optional notes or details" },
        location: { type: "string", description: "Optional location or meeting link" },
        recurrenceRule: { type: "string", description: "Optional RFC5545 RRULE (e.g. 'FREQ=WEEKLY;BYDAY=MO' or 'FREQ=DAILY')" },
      },
      required: ["summary", "startTime"],
    },
  },
  {
    name: "delete_calendar_events",
    description: "Delete one or more events from the connected Google Calendar by event ID, title/keyword, or all upcoming events in the next N days.",
    parameters: {
      type: "object",
      properties: {
        eventIds: {
          type: "array",
          items: { type: "string" },
          description: "Exact Google Calendar event IDs to delete",
        },
        titlesOrQueries: {
          type: "array",
          items: { type: "string" },
          description: "Event titles or keywords to match and delete from Google Calendar",
        },
        deleteAllUpcoming: {
          type: "boolean",
          description: "Set true ONLY when the user explicitly asks to clear all upcoming Google Calendar events.",
        },
        daysAhead: {
          type: "number",
          description: "Number of days ahead to search when matching or clearing events (default 30).",
        },
      },
    },
  },
  {
    name: "get_today_focus",
    description: "Get today's high-priority and urgent tasks across Abbay TV and personal work.",
    parameters: {
      type: "object",
      properties: {
        workspace: {
          type: "string",
          enum: ["all", "abbay_tv", "personal_projects"],
          description: "Optional workspace filter.",
        },
      },
    },
  },
  {
    name: "get_overdue_tasks",
    description: "Find all tasks that have passed their due date and are not yet completed.",
    parameters: {
      type: "object",
      properties: {
        workspace: {
          type: "string",
          enum: ["all", "abbay_tv", "personal_projects"],
        },
      },
    },
  },
  {
    name: "search_tasks",
    description: "Search across active, completed, and archived tasks by keyword, status, or assignee to find past tasks or verify what got done.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Optional keyword to match in title, description, or tags" },
        status: {
          type: "string",
          enum: ["all", "active", "completed", "archived"],
          description: "Filter by status group (default 'all').",
        },
        assignedTo: { type: "string", description: "Optional team member name" },
      },
    },
  },
  {
    name: "get_completed_tasks",
    description: "Retrieve recently completed or archived tasks with their completion timestamps for summaries and logs.",
    parameters: {
      type: "object",
      properties: {
        daysBack: { type: "number", description: "How many days back to inspect (default 14)" },
        includeArchived: { type: "boolean", description: "Include archived tasks (default true)" },
      },
    },
  },
  {
    name: "get_department_workload",
    description: "Inspect the Graphics Department team (Dani, Sura, Simon, Kiru, Bereket), active tasks, and identify who is overloaded or has free capacity.",
    parameters: {
      type: "object",
      properties: {
        includeNotes: {
          type: "boolean",
          description: "Optional: whether to include detailed notes on artist assignments.",
        },
      },
    },
  },
  {
    name: "balance_workload",
    description: "Analyze the current department load and urgent deliverables, and generate a balanced task distribution recommendation across team members.",
    parameters: {
      type: "object",
      properties: {
        urgentTaskTitles: {
          type: "array",
          items: { type: "string" },
          description: "Optional list of urgent task titles or deliverables to distribute.",
        },
      },
    },
  },
  {
    name: "create_task",
    description: "Create a new task in the database for Abbay TV or personal projects.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Title of the task" },
        workspace: {
          type: "string",
          enum: ["abbay_tv", "personal_projects"],
          description: "Target workspace",
        },
        assignedTo: { type: "string", description: "Team member name (Dani, Sura, Simon, Kiru, or Bereket)" },
        dueDate: { type: "string", description: "Due date in YYYY-MM-DD format" },
        priority: {
          type: "string",
          enum: ["low", "medium", "high", "urgent"],
          description: "Task priority",
        },
        deliverableType: {
          type: "string",
          description: "Type of deliverable (e.g. Promo, Advert, Lower Third, L-Shape, Media Pack, Thumbnail, YouTube)",
        },
        estimatedHours: { type: "number", description: "Estimated hours to complete" },
        recurringSchedule: {
          type: "string",
          description: "Optional recurring schedule pattern (e.g. 'Daily', 'Every Monday', 'Weekly', 'Monthly')",
        },
        subtasks: {
          type: "array",
          items: { type: "string" },
          description: "Optional list of subtask titles inside this single task (e.g. ['Sync files', 'Rough cut']). Use this whenever the user asks for subtasks in one task instead of creating separate tasks.",
        },
        description: { type: "string", description: "Detailed description of requirements (ignored if subtasks are provided)" },
      },
      required: ["title"],
    },
  },
  {
    name: "update_task",
    description: "Update an existing task's title, status, priority, due date, recurring schedule, or subtasks.",
    parameters: {
      type: "object",
      properties: {
        taskTitleOrId: { type: "string", description: "Task ID or approximate title" },
        title: { type: "string", description: "Optional new task title" },
        status: {
          type: "string",
          enum: ["backlog", "todo", "in_progress", "in_review", "blocked", "completed"],
        },
        assignedTo: { type: "string", description: "New assignee" },
        priority: { type: "string", enum: ["low", "medium", "high", "urgent"] },
        dueDate: { type: "string", description: "New due date in YYYY-MM-DD" },
        recurringSchedule: { type: "string", description: "Updated recurring schedule or empty string to clear" },
        subtasks: {
          type: "array",
          items: { type: "string" },
          description: "Subtask titles to set or append on this task",
        },
        appendSubtasks: {
          type: "boolean",
          description: "If true, append subtasks to existing ones instead of replacing them (default false)",
        },
      },
      required: ["taskTitleOrId"],
    },
  },
  {
    name: "delete_tasks",
    description: "Delete one or more tasks directly from the database. Supports deleting specific tasks by ID/title or clearing all/matching tasks in one call when requested by the user.",
    parameters: {
      type: "object",
      properties: {
        taskIds: {
          type: "array",
          items: { type: "string" },
          description: "Exact task IDs to delete",
        },
        titlesOrQueries: {
          type: "array",
          items: { type: "string" },
          description: "Task titles or keywords to match and delete",
        },
        deleteAll: {
          type: "boolean",
          description: "Set true ONLY when the user explicitly commands deleting all tasks or clearing the entire task list.",
        },
        workspace: {
          type: "string",
          enum: ["all", "abbay_tv", "personal_projects"],
          description: "Optional workspace filter when deleteAll is true (default 'all')",
        },
        status: {
          type: "string",
          enum: ["all", "active", "completed", "archived"],
          description: "Optional status filter when deleteAll is true (default 'all')",
        },
        alsoDeleteFromCalendar: {
          type: "boolean",
          description: "Set true to also delete matching Google Calendar events (default false).",
        },
      },
    },
  },
  {
    name: "request_task_deletion",
    description: "Legacy single-task deletion confirmation prompt. Prefer `delete_tasks` when the user explicitly asks to delete tasks.",
    parameters: {
      type: "object",
      properties: {
        taskTitleOrId: { type: "string", description: "Task ID or exact title to delete" },
        reason: { type: "string", description: "Reason for deletion" },
      },
      required: ["taskTitleOrId"],
    },
  },
  {
    name: "search_memories",
    description: "Search stored personal memories, team preferences, client rules, and past decisions.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search keyword or topic" },
        category: {
          type: "string",
          enum: [
            "all",
            "role_responsibilities",
            "team_profiles",
            "client_preferences",
            "decisions",
            "workflows",
            "long_term_goals",
          ],
        },
      },
      required: ["query"],
    },
  },
  {
    name: "save_memory",
    description: "Save a new persistent memory, decision, client preference, or workflow instruction.",
    parameters: {
      type: "object",
      properties: {
        category: {
          type: "string",
          enum: [
            "role_responsibilities",
            "team_profiles",
            "client_preferences",
            "decisions",
            "workflows",
            "long_term_goals",
            "general_notes",
          ],
        },
        title: { type: "string", description: "Short summary title of the memory" },
        content: { type: "string", description: "The detailed knowledge or rule to store" },
        importance: { type: "number", description: "1 (minor) to 5 (critical)" },
      },
      required: ["category", "title", "content"],
    },
  },
  {
    name: "generate_daily_plan",
    description: "Generate a realistic daily plan balancing Abbay TV responsibilities and personal projects without burnout.",
    parameters: {
      type: "object",
      properties: {
        focusArea: {
          type: "string",
          description: "Optional focus area (e.g. all, broadcast, freelance, personal)",
        },
      },
    },
  },
  {
    name: "generate_weekly_report",
    description: "Generate a professional management report of the Graphics Department's weekly output for Abbay TV leadership.",
    parameters: {
      type: "object",
      properties: {
        department: {
          type: "string",
          description: "Department name (default: Abbay TV Graphics Department)",
        },
      },
    },
  },
  {
    name: "detect_neglected_projects",
    description: "Identify any projects that have had no recent task activity or progress.",
    parameters: {
      type: "object",
      properties: {
        workspace: {
          type: "string",
          description: "Optional workspace filter (e.g. all, abbay_tv, personal_projects)",
        },
      },
    },
  },
];

// Tool Execution Handlers
export async function executeTool(name: string, args: any): Promise<{ result: any; pendingConfirmation?: any }> {
  const now = new Date();

  switch (name) {
    case "get_schedule_overview": {
      const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
      const endToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      const startTomorrow = new Date(startToday);
      startTomorrow.setDate(startTomorrow.getDate() + 1);
      const endTomorrow = new Date(endToday);
      endTomorrow.setDate(endTomorrow.getDate() + 1);

      const allActive = await db.task.findMany({
        where: {
          status: { not: "completed" },
          workspace: { not: "client_work" },
        },
        orderBy: [{ dueDate: "asc" }, { priority: "desc" }],
      });

      const todayTasks = allActive.filter(
        (t) => t.dueDate && t.dueDate >= startToday && t.dueDate <= endToday
      );
      const tomorrowTasks = allActive.filter(
        (t) => t.dueDate && t.dueDate >= startTomorrow && t.dueDate <= endTomorrow
      );
      const recurringTasks = allActive.filter((t) => Boolean(t.recurringSchedule));
      const overdueTasks = allActive.filter((t) => t.dueDate && t.dueDate < startToday);

      let calendarData: any = { connected: false, events: [] };
      if (args.includeCalendar !== false) {
        const endWindow = new Date(endTomorrow);
        calendarData = await listCalendarEvents({
          timeMin: startToday.toISOString(),
          timeMax: endWindow.toISOString(),
          maxResults: 25,
        });
      }

      const formatTask = (t: any) => ({
        id: t.id,
        title: t.title,
        priority: t.priority,
        status: t.status,
        assignedTo: t.assignedTo || "Me",
        dueDate: t.dueDate ? new Date(t.dueDate).toISOString().split("T")[0] : null,
        recurringSchedule: t.recurringSchedule || null,
      });

      return {
        result: {
          todayDate: startToday.toISOString().split("T")[0],
          tomorrowDate: startTomorrow.toISOString().split("T")[0],
          todayTasks: todayTasks.map(formatTask),
          tomorrowTasks: tomorrowTasks.map(formatTask),
          recurringTasks: recurringTasks.map(formatTask),
          overdueCount: overdueTasks.length,
          googleCalendar: calendarData,
        },
      };
    }

    case "delete_calendar_events": {
      const calRes = await deleteCalendarEvents({
        eventIds: args.eventIds,
        titlesOrQueries: args.titlesOrQueries,
        daysAhead: args.daysAhead ? Number(args.daysAhead) : 30,
        deleteAllUpcoming: Boolean(args.deleteAllUpcoming),
      });
      return {
        result: {
          success: calRes.ok,
          deletedCount: calRes.deletedCount,
          deletedSummaries: calRes.deletedSummaries,
          error: calRes.error,
          message: calRes.ok
            ? calRes.deletedCount > 0
              ? `Deleted ${calRes.deletedCount} Google Calendar event(s): ${calRes.deletedSummaries.join(", ")}`
              : "No matching Google Calendar events found to delete."
            : calRes.error,
        },
      };
    }

    case "get_calendar_events": {
      const daysAhead = Math.max(1, Math.min(30, Number(args.daysAhead || 7)));
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
      const endOfRange = new Date(startOfDay);
      endOfRange.setDate(endOfRange.getDate() + daysAhead);
      const res = await listCalendarEvents({
        timeMin: startOfDay.toISOString(),
        timeMax: endOfRange.toISOString(),
        maxResults: 40,
      });
      return { result: res };
    }

    case "create_calendar_event": {
      const res = await createCalendarEvent({
        summary: args.summary,
        startTime: args.startTime,
        endTime: args.endTime,
        description: args.description,
        location: args.location,
        recurrenceRule: args.recurrenceRule,
      });
      return { result: res };
    }

    case "get_today_focus": {
      const workspace = args.workspace || "all";
      const metrics = await getTaskMetrics(now);
      let tasks = metrics.todayTasks;
      if (workspace !== "all") {
        tasks = tasks.filter((t) => t.workspace === workspace);
      }

      return {
        result: {
          count: tasks.length,
          tasks: tasks.slice(0, 15).map((t) => ({
            id: t.id,
            title: t.title,
            workspace: t.workspace,
            priority: t.priority,
            status: t.status,
            assignedTo: t.assignedTo || "Unassigned",
            dueDate: t.dueDate ? new Date(t.dueDate).toISOString().split("T")[0] : "No date",
            deliverableType: t.deliverableType,
          })),
        },
      };
    }

    case "get_overdue_tasks": {
      const metrics = await getTaskMetrics(now);
      let tasks = metrics.overdueTasks;
      if (args.workspace && args.workspace !== "all") {
        tasks = tasks.filter((t) => t.workspace === args.workspace);
      }

      return {
        result: {
          overdueCount: tasks.length,
          tasks: tasks.map((t) => ({
            id: t.id,
            title: t.title,
            workspace: t.workspace,
            assignedTo: t.assignedTo || "Unassigned",
            dueDate: t.dueDate ? new Date(t.dueDate).toISOString().split("T")[0] : "No date",
            priority: t.priority,
          })),
        },
      };
    }

    case "search_tasks": {
      const where: any = { workspace: { not: "client_work" } };
      if (args.status === "active") where.status = { notIn: ["completed", "archived"] };
      else if (args.status === "completed") where.status = "completed";
      else if (args.status === "archived") where.status = "archived";

      if (args.assignedTo) where.assignedTo = { contains: args.assignedTo };
      if (args.query) {
        where.OR = [
          { title: { contains: args.query } },
          { description: { contains: args.query } },
          { tags: { contains: args.query } },
        ];
      }

      const found = await db.task.findMany({
        where,
        orderBy: [{ updatedAt: "desc" }],
        take: 25,
      });

      return {
        result: {
          count: found.length,
          tasks: found.map((t) => ({
            id: t.id,
            title: t.title,
            status: t.status,
            priority: t.priority,
            assignedTo: t.assignedTo || "Me",
            dueDate: t.dueDate ? new Date(t.dueDate).toISOString().split("T")[0] : null,
            completedAt: t.completedAt ? new Date(t.completedAt).toISOString() : null,
            recurringSchedule: t.recurringSchedule || null,
          })),
        },
      };
    }

    case "get_completed_tasks": {
      const daysBack = Math.max(1, Math.min(90, Number(args.daysBack || 14)));
      const since = new Date(now);
      since.setDate(since.getDate() - daysBack);

      const statuses = args.includeArchived === false ? ["completed"] : ["completed", "archived"];
      const completed = await db.task.findMany({
        where: {
          workspace: { not: "client_work" },
          status: { in: statuses },
          OR: [{ completedAt: { gte: since } }, { updatedAt: { gte: since } }],
        },
        orderBy: [{ completedAt: "desc" }, { updatedAt: "desc" }],
        take: 30,
      });

      return {
        result: {
          daysBack,
          count: completed.length,
          tasks: completed.map((t) => ({
            id: t.id,
            title: t.title,
            status: t.status,
            assignedTo: t.assignedTo || "Me",
            completedAt: (t.completedAt || t.updatedAt).toISOString(),
          })),
        },
      };
    }

    case "get_department_workload": {
      const report = await getDepartmentWorkload(now);
      return {
        result: {
          department: report.department,
          lead: report.lead,
          totalActiveTasks: report.totalActiveTasks,
          totalAssignedHours: report.totalAssignedHours,
          workload: report.team,
          team: report.team,
          overloadedMembers: report.overloadedMembers.map((m) => `${m.name} (${m.assignedHours}h assigned / ${m.capacityHours}h capacity, ${m.loadPercent}%)`),
          availableMembers: report.availableMembers.map((m) => `${m.name} (${m.capacityHours - m.assignedHours}h available capacity)`),
          recommendations: report.recommendations,
        },
      };
    }

    case "balance_workload": {
      const report = await getDepartmentWorkload(now);
      return {
        result: {
          status: "analysis_complete",
          overloadedMembers: report.overloadedMembers.map(
            (o) => `${o.name} (${o.assignedHours}h assigned / ${o.capacityHours}h weekly capacity, ${o.loadPercent}% load)`
          ),
          availableMembers: report.availableMembers.map(
            (a) => `${a.name} (${a.capacityHours - a.assignedHours}h free capacity remaining)`
          ),
          recommendations: report.recommendations,
        },
      };
    }

    case "create_task": {
      const normalizedSubtasks = Array.isArray(args.subtasks)
        ? args.subtasks
            .map((s: any, idx: number) => {
              const title = typeof s === "string" ? s.trim() : String(s?.title || "").trim();
              if (!title) return null;
              return {
                id: `sub_${Date.now()}_${idx}`,
                title,
                done: Boolean(typeof s === "object" && s?.done),
              };
            })
            .filter(Boolean)
        : [];

      const { task, duplicateWarning, dateWarning, clarificationRequired } = await createTaskSafe({
        title: args.title,
        workspace: args.workspace || "personal_projects",
        description:
          normalizedSubtasks.length > 0
            ? JSON.stringify(normalizedSubtasks)
            : args.description || null,
        assignedTo: args.assignedTo || null,
        dueDate: args.dueDate,
        priority: args.priority || "medium",
        deliverableType: args.deliverableType || null,
        estimatedHours: args.estimatedHours ? Number(args.estimatedHours) : 1.0,
        recurringSchedule: args.recurringSchedule || undefined,
        anchorDate: now,
      });

      let message = `Created task "${task.title}" in workspace ${task.workspace}`;
      if (normalizedSubtasks.length > 0) {
        message += ` with ${normalizedSubtasks.length} subtask(s)`;
      }
      if (duplicateWarning) {
        message += `\n${duplicateWarning}`;
      }
      if (dateWarning) {
        message += `\n${dateWarning}`;
      }
      if (clarificationRequired) {
        message += `\nâš ï¸ Clarification recommended: The provided deadline appears to be a historical date.`;
      }

      return {
        result: {
          success: true,
          message,
          warning: duplicateWarning,
          dateWarning,
          clarificationRequired,
          task: {
            id: task.id,
            title: task.title,
            assignedTo: task.assignedTo,
            dueDate: task.dueDate?.toISOString().split("T")[0],
            priority: task.priority,
            workspace: task.workspace,
          },
        },
      };
    }

    case "update_task": {
      const search = args.taskTitleOrId;
      const task = await db.task.findFirst({
        where: {
          OR: [{ id: search }, { title: { contains: search } }],
        },
      });

      if (!task) {
        return { result: { success: false, error: `Could not find task matching "${search}"` } };
      }

      const data: any = {};
      if (args.title) data.title = String(args.title).trim();
      if (args.status) {
        data.status = args.status;
        if (args.status === "completed") data.completedAt = new Date();
      }
      if (args.assignedTo !== undefined) data.assignedTo = args.assignedTo || null;
      if (args.priority) data.priority = args.priority;
      if (args.recurringSchedule !== undefined) {
        data.recurringSchedule = args.recurringSchedule ? String(args.recurringSchedule).trim() : null;
      }
      if (args.dueDate) {
        data.dueDate = resolveDateDetailed(args.dueDate, { anchorDate: now, allowHistorical: true }).date;
      }
      if (Array.isArray(args.subtasks)) {
        let existingSubtasks: Array<{ id: string; title: string; done: boolean }> = [];
        if (args.appendSubtasks && task.description) {
          try {
            const parsed = JSON.parse(task.description);
            if (Array.isArray(parsed)) existingSubtasks = parsed;
          } catch {}
        }
        const incoming = args.subtasks
          .map((s: any, idx: number) => {
            const title = typeof s === "string" ? s.trim() : String(s?.title || "").trim();
            if (!title) return null;
            return {
              id: `sub_${Date.now()}_${idx}`,
              title,
              done: Boolean(typeof s === "object" && s?.done),
            };
          })
          .filter(Boolean) as Array<{ id: string; title: string; done: boolean }>;
        const merged = [...existingSubtasks, ...incoming];
        data.description = merged.length > 0 ? JSON.stringify(merged) : null;
      }

      const updated = await db.task.update({
        where: { id: task.id },
        data,
      });

      await db.activityLog.create({
        data: {
          taskId: task.id,
          action: "updated",
          details: `AI updated task: ${JSON.stringify(data)}`,
        },
      });

      return {
        result: {
          success: true,
          message: `Updated task "${updated.title}"`,
          task: updated,
        },
      };
    }

    case "delete_tasks": {
      const taskIds: string[] = Array.isArray(args.taskIds)
        ? args.taskIds.map((id: any) => String(id).trim()).filter(Boolean)
        : [];
      const queries: string[] = Array.isArray(args.titlesOrQueries)
        ? args.titlesOrQueries.map((q: any) => String(q).trim()).filter(Boolean)
        : [];
      const deleteAll = Boolean(args.deleteAll);

      if (!deleteAll && taskIds.length === 0 && queries.length === 0) {
        return {
          result: {
            success: false,
            error: "Provide taskIds, titlesOrQueries, or set deleteAll: true to delete tasks.",
          },
        };
      }

      let targetTasks: Array<{ id: string; title: string }> = [];

      if (deleteAll) {
        const where: any = {};
        if (args.workspace && args.workspace !== "all") {
          where.workspace = args.workspace;
        }
        if (args.status === "active") {
          where.status = { notIn: ["completed", "archived"] };
        } else if (args.status === "completed") {
          where.status = "completed";
        } else if (args.status === "archived") {
          where.status = "archived";
        }
        targetTasks = await db.task.findMany({
          where,
          select: { id: true, title: true },
        });
      } else {
        const orConditions: any[] = [];
        if (taskIds.length > 0) {
          orConditions.push({ id: { in: taskIds } });
        }
        for (const q of queries) {
          orConditions.push({ title: { contains: q, mode: "insensitive" } });
        }
        targetTasks = await db.task.findMany({
          where: { OR: orConditions },
          select: { id: true, title: true },
        });
      }

      if (targetTasks.length === 0) {
        let calendarDeletedCount = 0;
        let calendarDeletedSummaries: string[] = [];
        if (args.alsoDeleteFromCalendar) {
          const calRes = await deleteCalendarEvents({
            titlesOrQueries: queries,
            deleteAllUpcoming: deleteAll,
          });
          if (!calRes.ok) {
            return {
              result: {
                success: false,
                deletedCount: 0,
                error: calRes.error,
                message: calRes.error || "Failed to delete Google Calendar events.",
              },
            };
          }
          calendarDeletedCount = calRes.deletedCount;
          calendarDeletedSummaries = calRes.deletedSummaries;
        }
        return {
          result: {
            success: true,
            deletedCount: 0,
            deletedTitles: [],
            calendarDeletedCount,
            calendarDeletedSummaries,
            message:
              calendarDeletedCount > 0
                ? `Deleted ${calendarDeletedCount} Google Calendar event(s): ${calendarDeletedSummaries.join(", ")}`
                : "No matching tasks found to delete.",
          },
        };
      }

      const idsToDelete = targetTasks.map((t) => t.id);
      const deletedTitles = targetTasks.map((t) => t.title);

      const deleted = await db.task.deleteMany({
        where: { id: { in: idsToDelete } },
      });

      let calendarDeletedCount = 0;
      if (args.alsoDeleteFromCalendar) {
        const calRes = await deleteCalendarEvents({
          titlesOrQueries: deleteAll ? undefined : deletedTitles,
          deleteAllUpcoming: deleteAll,
        });
        if (calRes.ok) {
          calendarDeletedCount = calRes.deletedCount;
        }
      }

      await db.activityLog.create({
        data: {
          taskId: null,
          action: "deleted",
          details: `AI deleted ${deleted.count} task(s): ${deletedTitles.slice(0, 10).join(", ")}`,
        },
      });

      return {
        result: {
          success: true,
          deletedCount: deleted.count,
          deletedTitles,
          calendarDeletedCount,
          message: `Deleted ${deleted.count} task(s): ${deletedTitles.join(", ")}${
            calendarDeletedCount > 0 ? ` and ${calendarDeletedCount} Google Calendar event(s)` : ""
          }`,
        },
      };
    }

    case "request_task_deletion": {
      const search = args.taskTitleOrId;
      const task = await db.task.findFirst({
        where: {
          OR: [{ id: search }, { title: { contains: search } }],
        },
      });

      if (!task) {
        return { result: { success: false, error: `Task matching "${search}" not found.` } };
      }

      // Consequential action safeguard: return confirmation required payload
      const confirmation = {
        id: `confirm_${Date.now()}`,
        actionType: "delete_task",
        title: `Confirm Deletion: "${task.title}"`,
        description: `Are you sure you want to delete this task? This action cannot be undone. Reason: ${args.reason || "User requested deletion"}`,
        payload: { actionType: "delete_task", taskId: task.id, taskTitle: task.title },
        status: "pending",
      };

      return {
        result: {
          status: "confirmation_required",
          message: `Deleting "${task.title}" requires your explicit confirmation. Please review the confirmation prompt below.`,
        },
        pendingConfirmation: confirmation,
      };
    }

    case "get_growth_and_accomplishments": {
      const achievements = await db.achievement.findMany({
        orderBy: [{ achievedAt: "desc" }],
        take: 10,
      });
      const completedTasks = await db.task.findMany({
        where: { status: "completed" },
        take: 10,
      });
      return {
        result: {
          accomplishmentsCount: achievements.length + completedTasks.length,
          achievements,
          completedTasks: completedTasks.map((t) => ({ title: t.title, workspace: t.workspace, assignedTo: t.assignedTo })),
        },
      };
    }

    case "record_accomplishment": {
      const achievement = await db.achievement.create({
        data: {
          title: args.title,
          description: args.description || null,
          category: args.category || "abbay_tv",
          type: args.type || "milestone",
          metric: args.metric || null,
          impact: args.impact || "high",
        },
      });
      return {
        result: {
          success: true,
          message: `Recorded accomplishment: "${achievement.title}" in ${achievement.category}`,
          achievementId: achievement.id,
        },
      };
    }

    case "search_memories": {
      const memories = await db.memory.findMany({
        where: {
          OR: [
            { title: { contains: args.query } },
            { content: { contains: args.query } },
            { tags: { contains: args.query } },
          ],
        },
        take: 5,
      });

      return {
        result: {
          foundCount: memories.length,
          memories: memories.map((m) => ({
            id: m.id,
            title: m.title,
            category: m.category,
            content: m.content,
            importance: m.importance,
          })),
        },
      };
    }

    case "save_memory": {
      const memory = await db.memory.create({
        data: {
          category: args.category || "general_notes",
          title: args.title,
          content: args.content,
          importance: args.importance || 3,
          source: "chat_extracted",
        },
      });

      return {
        result: {
          success: true,
          message: `Stored memory: "${memory.title}" in category ${memory.category}`,
          memoryId: memory.id,
        },
      };
    }

    case "generate_daily_plan": {
      const [tvTasks, clientTasks, personalTasks] = await Promise.all([
        db.task.findMany({
          where: { workspace: "abbay_tv", status: { not: "completed" } },
          orderBy: [{ priority: "desc" }, { dueDate: "asc" }],
          take: 3,
        }),
        db.task.findMany({
          where: { workspace: "client_work", status: { not: "completed" } },
          orderBy: [{ priority: "desc" }, { dueDate: "asc" }],
          take: 3,
        }),
        db.task.findMany({
          where: { workspace: "personal_projects", status: { not: "completed" } },
          orderBy: [{ priority: "desc" }, { dueDate: "asc" }],
          take: 3,
        }),
      ]);

      const tvSummary =
        tvTasks.length > 0
          ? tvTasks.map((t) => `${t.title} (${t.assignedTo || "Unassigned"}, ${t.priority})`).join("; ")
          : "Routine broadcast queue monitoring & team support";

      const middaySummary = "Review pending team promos, verify on-air broadcast standards, and sign off on graphics packages";

      const personalSummary =
        personalTasks.length > 0
          ? personalTasks.map((t) => `${t.title} (${t.priority})`).join("; ")
          : "Personal skill development & tutorial recording";

      const allActive = [...tvTasks, ...personalTasks];

      const plan = {
        date: now.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "short", day: "numeric" }),
        morningBlock: `09:00 - 12:30: Abbay TV High-Impact Review & Team Coordination (Focus: ${tvSummary}).`,
        middayBlock: `13:30 - 15:30: Team Production & Deliverable Approvals (${middaySummary}).`,
        afternoonBlock: `16:00 - 17:30: Broadcast Production Wrap & Station Quality Check (Finalizing daily transmissions).`,
        eveningBlock: `18:00 - 19:30: Personal Creative Projects & Long-Term Assets (Focus: ${personalSummary}).`,
        priorities: allActive.map((t) => `â€¢ [${t.workspace.toUpperCase()}] ${t.title} (${t.assignedTo || "You"})`),
      };

      return { result: plan };
    }

    case "generate_weekly_report": {
      const [completedThisWeek, activeTvTasks, tvProjects, workloadReport] = await Promise.all([
        db.task.findMany({
          where: {
            workspace: "abbay_tv",
            status: "completed",
          },
        }),
        db.task.findMany({
          where: {
            workspace: "abbay_tv",
            status: { not: "completed" },
          },
          orderBy: [{ priority: "desc" }, { dueDate: "asc" }],
        }),
        db.project.findMany({
          where: { workspace: "abbay_tv" },
        }),
        getDepartmentWorkload(now),
      ]);

      const projectHighlights = tvProjects.map(
        (p) => `${p.title} currently at ${p.progress}% progress (${p.status}, Target: ${p.targetDate ? p.targetDate.toISOString().split("T")[0] : "TBD"}).`
      );

      const highlights = [
        `Completed ${completedThisWeek.length} broadcast graphics deliverable(s) on record.`,
        ...projectHighlights,
      ];

      const report = {
        department: "Abbay TV Graphics Department",
        lead: "Bereket (Graphics Department Lead)",
        period: `Current Broadcast Week (${now.toLocaleDateString("en-US", { month: "short", year: "numeric" })})`,
        highlights,
        completedDeliverables:
          completedThisWeek.length > 0
            ? completedThisWeek.map((t) => `${t.title} - ${t.deliverableType || "Graphics"} (${t.assignedTo || "Team"})`)
            : ["No completed tasks logged this cycle."],
        inProgressProduction: activeTvTasks.map(
          (t) => `${t.title} - Assigned: ${t.assignedTo || "Unassigned"} (Due: ${t.dueDate ? t.dueDate.toISOString().split("T")[0] : "TBD"}, Priority: ${t.priority})`
        ),
        teamStatusSummary: workloadReport.team
          .map((m) => `${m.name}: ${m.assignedHours}h assigned / ${m.capacityHours}h capacity (${m.loadPercent}% load - ${m.status})`)
          .join(" | "),
        recommendations: workloadReport.recommendations,
      };

      return { result: report };
    }

    case "detect_neglected_projects": {
      const projects = await db.project.findMany({
        where: { status: { not: "completed" } },
        include: { tasks: true },
      });

      const neglected = projects.filter((p) => {
        const hasOpenTasks = p.tasks.some((t) => t.status === "in_progress" || t.status === "todo");
        return !hasOpenTasks || p.progress < 50;
      });

      return {
        result: {
          count: neglected.length,
          neglectedProjects: neglected.map((p) => ({
            id: p.id,
            title: p.title,
            workspace: p.workspace,
            progress: `${p.progress}%`,
            nextAction: p.nextAction || "No next action defined",
            recommendation: `Schedule a 2-hour milestone block to advance "${p.title}"`,
          })),
        },
      };
    }


    default:
      return { result: { error: `Tool ${name} not recognized` } };
  }
}
