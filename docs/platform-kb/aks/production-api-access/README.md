# Production AKS API access

DevPod is the reported operator path for production. Entra-backed access is also reported. The endpoint exposure, effective network routes, and AKS authorization mode still need confirmation from an approved workplace environment.

**Decision.** Keep DevPod if its production workspaces provide a restricted network path and authenticate each operator individually. Consider Azure Bastion with a private admin VM if there is a gap in workspace isolation or a need for a separate privileged operations path.

For application teams preparing for go-live, see the [pre-live engineering access pilot plan](pre-live-engineering-access-plan.md).

## The three access controls

| Control | What to verify |
| --- | --- |
| Network reachability | The production Kubernetes API is private. Approved operator workspaces and required automation can resolve the API hostname and reach it over HTTPS. General-purpose workspaces and other unapproved networks cannot connect. |
| Authentication | Human operators use their own Microsoft Entra identities through `kubelogin`. Verify the applicable Conditional Access policy against the actual login flow. |
| Authorization | Identify whether the cluster uses **Azure RBAC for Kubernetes** or **Kubernetes RBAC with Entra groups**. Grant routine access at the narrowest useful scope and use time-limited elevation for privileged work. The Azure **Cluster User** role grants user kubeconfig retrieval. Kubernetes API permissions come from the configured authorization model. |

[Microsoft AKS identity guidance](https://learn.microsoft.com/en-us/azure/aks/operator-best-practices-identity) · [Azure RBAC for Kubernetes](https://learn.microsoft.com/en-us/azure/aks/entra-id-authorization) · [Kubernetes RBAC with Entra groups](https://learn.microsoft.com/en-us/azure/aks/azure-ad-rbac)

## When to use Bastion

- **Keep DevPod** when production workspaces are managed and isolated, workspace access is restricted to approved operators, and Kubernetes audit records identify the individual caller. Check where `kubectl` actually runs and which network originates the API connection.
- **Use Azure Bastion and a private admin VM** when a dedicated privileged path is needed. Operators sign in individually, then run `kubectl` on the VM with their own Entra identity. Give the VM private DNS and HTTPS reachability to the API. Restrict any parallel general-purpose route if the admin VM is meant to enforce the boundary.
- **Use an existing private network path** when a corporate VPN or ExpressRoute already provides equivalent restrictions. If the API remains public during a migration, use authorized IP ranges for known management and automation egress where supported.

[Private AKS access patterns](https://learn.microsoft.com/en-us/azure/architecture/security/access-azure-kubernetes-service-cluster-api-server) · [AKS control-plane networking](https://learn.microsoft.com/en-us/azure/aks/plan-control-plane-networking) · [Public API authorized IP ranges](https://learn.microsoft.com/en-us/azure/aks/api-server-authorized-ip-ranges)

## Verify the controls on one production cluster

Run these checks from approved workplace environments. Record the source environment, time, expected outcome, and observed result in the internal change or review record.

1. **Read the AKS settings.** Check private cluster mode, API Server VNet Integration, public access and authorized ranges, Entra integration, the Kubernetes authorization mode, local accounts, and Run Command. Confirm the effective network path from the source environments in the next step.
2. **Check reachability from both sides.** From approved DevPod, confirm private DNS and HTTPS connectivity. From an unapproved source, confirm the API cannot be reached. An HTTP authentication or authorization response means the network path is open.
3. **Check identity and scope.** From the approved path, run `kubectl auth whoami` using the operator's own kubeconfig. Confirm an allowed read and use `kubectl auth can-i` to check that an out-of-scope action is denied without attempting that action.
4. **Check elevation and audit.** If privileged access uses Entra Privileged Identity Management, check effective access before activation, during the approved window, and after expiry once identity and authorization changes have propagated. Find the named operator's read in `kube-audit` or use an existing approved write event in `kube-audit-admin`.
5. **Check management and recovery paths.** Review who can use AKS Run Command, request local admin credentials, re-enable local accounts, or change endpoint settings. Run Command can execute via Azure Resource Manager without direct API connectivity. Keep break-glass access documented and tested. Confirm Flux and any required pipeline runners keep their own scoped identities and intended connectivity.

[AKS monitoring and audit logs](https://learn.microsoft.com/en-us/azure/aks/monitor-aks) · [AKS Run Command](https://learn.microsoft.com/en-us/azure/aks/access-private-cluster) · [AKS local accounts](https://learn.microsoft.com/en-us/azure/aks/local-accounts)

If the DevPod path passes these checks, keep it. If it fails, use the failed check to choose between tightening DevPod, narrowing the corporate network route, or introducing a dedicated Bastion path.
