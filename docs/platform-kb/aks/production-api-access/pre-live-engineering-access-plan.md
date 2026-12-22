# Pilot engineering access before an AKS application goes live

Request approval for a pilot on one production-managed cluster and one application namespace. Named engineers can inspect application logs, events, and rollout status during an approved window. Engineers prepare and verify deployments while the approved pipeline or GitOps controller applies changes. Use temporary service principal (SPN) elevation only for an approved automated task that needs additional permissions.

This is a proposal for the application owner, SRE, and the identity team. The production authorization mode, access path, and current permissions need to be confirmed in the workplace environment.

## Agree the pilot scope

| Decision | Proposed starting point |
| --- | --- |
| Target | One AKS cluster and one application namespace. Identify both in the internal change record. |
| People | Two named application engineers and an SRE sponsor. The identity team owns PIM configuration. |
| Timing | Start with a two-hour rehearsal. Schedule any production window separately with an explicit UTC start and end. End pilot eligibility before go-live. |
| Diagnostics | Read approved application pod logs, events, and rollout status. Keep Secrets, shell access, port forwarding, workload changes, and other namespaces outside the grant. |
| Deployment | Engineers prepare the reviewed change and verify the result. The approved pipeline or GitOps controller deploys and rolls back under its own identity. |
| Success | Engineers diagnose a rehearsal issue and verify a rollout without SRE running routine commands on their behalf. Record time to the first useful diagnostic and any SRE intervention. Verify access expires. |

## Confirm the access model

1. **SRE checks the target.** Confirm the approved DevPod or equivalent network path, Entra integration, Kubernetes authorization mode, local account settings, and audit log collection. Review inherited Azure roles, Kubernetes bindings, and AKS admin groups for existing grants that could hide a failed expiry test. Use the [production AKS access guide](README.md).
2. **The identity team configures named access.** Use Microsoft Entra Privileged Identity Management (PIM) for time-bound membership in a dedicated security group. Set the activation duration and require the approval, justification, and authentication controls agreed with SRE. Set an end date for eligibility so access cannot be reactivated after the pilot. [AKS PIM guidance](https://learn.microsoft.com/en-us/azure/aks/privileged-identity-management) · [PIM group activation](https://learn.microsoft.com/en-us/entra/id-governance/privileged-identity-management/groups-activate-roles)
3. **SRE grants namespace diagnostics.** Where Azure RBAC for Kubernetes is enabled, start with **Azure Kubernetes Service RBAC Reader** at namespace scope and check the effective permissions. Where the cluster uses Kubernetes RBAC with Entra groups, bind a namespace Role to the group and grant only the diagnostic verbs needed on pods, pod logs, events, and rollout resources. If the approved login flow needs user kubeconfig retrieval, verify the separate permission for it. [Azure RBAC for AKS](https://learn.microsoft.com/en-us/azure/aks/entra-id-authorization) · [Kubernetes RBAC with Entra groups](https://learn.microsoft.com/en-us/azure/aks/azure-ad-rbac)
4. **The application owner confirms the deployment route.** Record the repository or pipeline, approver, expected revision, rollback revision, and who can trigger each operation. Agree which logs engineers can view and where any diagnostic evidence can be stored.

## Schedule an SPN grant if automation needs it

Use the deployment identity's existing permissions when they cover the task. If automation needs additional permissions, identify the exact operation, justify its scope, and rehearse the grant and revocation on a representative non-production cluster. For Kubernetes RBAC with Entra groups, use the cluster's approved access mechanism or have SRE execute the task. An Azure RBAC assignment grants Kubernetes API permissions only where AKS uses Azure RBAC for Kubernetes authorization.

1. **Select the identity and role.** Use a dedicated automation SPN with federation where supported. Choose the narrowest role that covers the operation. If the approved operation requires full cluster admin, use **Azure Kubernetes Service RBAC Cluster Admin** at the individual AKS resource scope. That role controls every namespace. Keep SPN credentials out of engineer workspaces. [AKS authorization roles](https://learn.microsoft.com/en-us/azure/aks/concepts-cluster-authorization) · [AKS workload identity authentication](https://learn.microsoft.com/en-us/azure/aks/kubelogin-authentication)
2. **Schedule the role assignment.** Have an authorized administrator create a **time-bound active** assignment in PIM. Record the SPN object ID, role, AKS resource scope, UTC start and end, change reference, and schedule request ID internally. Azure's role assignment schedule API supports resource scope and an `AdminAssign` request with an end time. An SPN uses the role during the scheduled window without activating it. The role grant expires and the SPN continues to exist. [PIM support for service principals](https://learn.microsoft.com/en-us/entra/id-governance/privileged-identity-management/pim-deployment-plan) · [Azure role assignment schedule API](https://learn.microsoft.com/en-us/rest/api/authorization/role-assignment-schedule-requests/create)
3. **Agree how to stop early.** Name the SRE and identity owners who can stop the job and remove the active grant. If the job creates bindings, identities, credentials, or other access changes, list those changes in the rollback and review them at closeout. The assignment's expiry does not undo changes made during the window.

## Rehearse the checks and record the results

Use a representative non-production cluster first. Run production checks only after the scope and window are approved. Use the actual engineer and runner identities from their approved network paths.

| When | Expected result and evidence |
| --- | --- |
| Before activation | `kubectl auth whoami` identifies the engineer. The pilot identity cannot read the target pod logs under the proposed grant. If the SPN exception is planned, check that its proposed elevated action is denied. Record the principal and baseline result. |
| During engineer access | Read logs from an approved pod and see events and rollout status in the app namespace. Use `kubectl auth can-i` to check that reading Secrets, creating `pods/exec` or `pods/portforward`, patching deployments, and reading pod logs in another namespace are denied. Record outcomes and the corresponding named Kubernetes audit event. |
| During the deployment rehearsal | Deploy a reviewed revision through the approved pipeline. The engineer checks rollout status and logs. Record the approved change, pipeline run, deployed revision, and rollback rehearsal result. |
| During an SPN exception | Confirm the runner's identity and use `kubectl auth can-i` for the approved elevated action. Execute only the approved task. Record the assignment schedule, job result, and audit entries for the operation. |
| After expiry or early revocation | Confirm PIM shows the grant or membership has ended. Repeat the authorization checks using the rehearsal session and a fresh sign-in from the approved path. Record the actual time access is denied. Access changes may take time to propagate. Treat access that persists beyond the agreed tolerance as a failed pilot and have SRE and identity owners investigate effective grants and cached access. |

For example, use the engineer's normal kubeconfig and replace the placeholders internally.

```bash
kubectl auth whoami
kubectl auth can-i get pods --subresource=log -n '{{APP_NAMESPACE}}'
kubectl logs -n '{{APP_NAMESPACE}}' '{{APP_POD}}' --tail=20
kubectl get events -n '{{APP_NAMESPACE}}'
kubectl rollout status -n '{{APP_NAMESPACE}}' 'deployment/{{APP_DEPLOYMENT}}' --timeout=30s
kubectl auth can-i get secrets -n '{{APP_NAMESPACE}}'
kubectl auth can-i create pods --subresource=exec -n '{{APP_NAMESPACE}}'
kubectl auth can-i create pods --subresource=portforward -n '{{APP_NAMESPACE}}'
kubectl auth can-i patch deployments.apps -n '{{APP_NAMESPACE}}'
kubectl auth can-i get pods --subresource=log -n '{{OTHER_APPROVED_TEST_NAMESPACE}}'
```

Record pass or fail and timestamps without copying application logs or internal identifiers into public documentation. Use `kube-audit` for read evidence and Azure activity or PIM records for assignment changes. [AKS monitoring and audit categories](https://learn.microsoft.com/en-us/azure/aks/monitor-aks)

## Close the pilot before go-live

SRE and the application owner review the diagnosis, deployment, rollback, audit, and expiry evidence. Confirm pilot eligibility has ended and clean up pilot-specific access through the approved change process. Keep the release decision separate from the access pilot. If routine diagnostics still require SRE, record the missing permission or telemetry with an owner and review it before any extension.
