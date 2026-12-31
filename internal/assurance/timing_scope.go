package assurance

// TimingWorkspace returns the server-configured binding for timing records.
// An unbound panel has its own empty scope, distinct from every named workspace.
// The database reader independently checks the current binding in its snapshot.
func (s *Service) TimingWorkspace() string {
	if s == nil {
		return ""
	}
	return s.cfg.Workspace
}
