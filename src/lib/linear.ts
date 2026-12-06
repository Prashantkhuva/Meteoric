// Linear GraphQL helpers shared by the admin API routes and the MCP tools. Neutral: no [Mobile] prefix and
// no mobile labels here; callers pass their own titles and label ids. Config is read from env at call time.
const LINEAR_URL = "https://api.linear.app/graphql";

export function linearFetch(query: string, variables?: unknown) {
  return fetch(LINEAR_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: process.env.LINEAR_API_KEY!,
    },
    body: JSON.stringify(
      variables === undefined ? { query } : { query, variables },
    ),
  });
}

// Raw response body, errors included. For callers that ignore failures (report-error's label attach).
export async function linearRequest(query: string, variables?: unknown) {
  return (await linearFetch(query, variables)).json();
}

export async function linearQuery(query: string, variables: unknown) {
  const json = await linearRequest(query, variables);
  if (json.errors) {
    throw new Error(json.errors[0]?.message || "Linear API error");
  }
  return json.data;
}

export async function createLinearIssue({
  title,
  description,
  labelIds,
}: {
  title: string;
  description: string;
  labelIds?: Array<string | null>;
}) {
  const mutation = `
    mutation IssueCreate($input: IssueCreateInput!) {
      issueCreate(input: $input) {
        success
        issue { id identifier url }
      }
    }
  `;

  const data = await linearQuery(mutation, {
    input: {
      title,
      description,
      teamId: process.env.LINEAR_TEAM_ID,
      labelIds: labelIds?.length ? labelIds : undefined,
    },
  });
  return data?.issueCreate?.issue;
}

export async function findOrCreateLabel(name: string): Promise<string | null> {
  const query = `
    query { teams { nodes { id labels { nodes { id name } } } } }
  `;
  const json = await linearRequest(query);
  const teams = json.data?.teams?.nodes || [];
  for (const team of teams) {
    const label = team.labels?.nodes?.find(
      (l: { id: string; name: string }) => l.name === name,
    );
    if (label) return label.id;
  }

  const teamId = teams[0]?.id;
  if (!teamId) return null;

  const createMutation = `
    mutation IssueLabelCreate($input: IssueLabelCreateInput!) {
      issueLabelCreate(input: $input) { success issueLabel { id } }
    }
  `;
  const createJson = await linearRequest(createMutation, {
    input: { name, teamId },
  });
  return createJson.data?.issueLabelCreate?.issueLabel?.id || null;
}

export interface UpdateIssueParams {
  issueId: string;
  title?: string;
  stateId?: string;
  assigneeId?: string | null;
  priority?: number;
  comment?: string;
}

export async function updateIssue({
  issueId,
  title,
  stateId,
  assigneeId,
  priority,
  comment,
}: UpdateIssueParams) {
  const updates: Record<string, unknown> = {};
  if (title) updates.title = title;
  if (stateId) updates.stateId = stateId;
  if (assigneeId !== undefined) updates.assigneeId = assigneeId || null;
  if (priority !== undefined) updates.priority = priority;

  const mutation = `
    mutation IssueUpdate($id: String!, $input: IssueUpdateInput!) {
      issueUpdate(id: $id, input: $input) {
        success
        issue { id identifier title url state { name color } assignee { displayName } }
      }
    }
  `;

  const data = await linearQuery(mutation, {
    id: issueId,
    input: updates,
  });

  const issue = data.issueUpdate?.issue;

  if (comment?.trim() && issue) {
    const commentMutation = `
      mutation CommentCreate($input: CommentCreateInput!) {
        commentCreate(input: $input) { success comment { id } }
      }
    `;
    await linearQuery(commentMutation, {
      input: { body: comment, issueId },
    });
  }

  return issue;
}

export async function getIssueStates() {
  const query = `
    query TeamStates($teamId: ID!) {
      workflowStates(filter: { team: { id: { eq: $teamId } }, type: { eq: "unstarted" } }) {
        nodes { id name color }
      }
    }
  `;
  const data = await linearQuery(query, { teamId: process.env.LINEAR_TEAM_ID });
  return data.workflowStates.nodes;
}
