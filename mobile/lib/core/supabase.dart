import 'package:supabase_flutter/supabase_flutter.dart';

import 'config.dart';
import 'fcm_service.dart';
import 'notification_state.dart';

/// Thin auth wrapper around the Supabase SDK. `instance` exposes the raw
/// SupabaseClient; static helpers cover sign in/out and session refresh.
///
/// Session persistence is handled by the SDK itself via
/// [SharedPreferencesLocalStorage] (reliable plain SharedPreferences —
/// flutter_secure_storage 11.x was silently dropping writes on Android).
class AuthService {
  static final SupabaseClient instance = Supabase.instance.client;

  /// Must be called once before runApp.
  static Future<void> init() async {
    await Supabase.initialize(
      url: AppConfig.supabaseUrl,
      publishableKey: AppConfig.supabaseAnonKey,
      authOptions: FlutterAuthClientOptions(
        authFlowType: AuthFlowType.pkce,
        persistSession: true,
        localStorage: SharedPreferencesLocalStorage(
          persistSessionKey: 'sb_session',
        ),
      ),
    );
  }

  static String? get accessToken {
    return instance.auth.currentSession?.accessToken;
  }

  static User? get user => instance.auth.currentUser;

  static bool get isSignedIn => accessToken != null;

  /// Refreshes the current session (access tokens expire hourly). The SDK
  /// re-persists the rotated session automatically.
  static Future<bool> refreshSession() async {
    try {
      final res = await instance.auth.refreshSession();
      return res.session != null;
    } catch (_) {}
    return false;
  }

  static Future<void> signIn(String email, String password) async {
    await instance.auth.signInWithPassword(
      email: email.trim(),
      password: password,
    );
  }

  static Future<void> signOut() async {
    await FcmService.instance.removeToken();
    NotificationState.instance.reset();
    await instance.auth.signOut();
  }

  // ── Role helpers ──────────────────────────────────────────────────────

  /// Fetch the current user's role row from user_roles.
  /// Falls back to superadmin for work.prashantkhuva@gmail.com
  /// if no role row exists (same as web useUserRole hook).
  static Future<Map<String, dynamic>?> get myRole async {
    final u = user;
    if (u == null) return null;
    try {
      final data = await instance
          .from('user_roles')
          .select()
          .eq('user_id', u.id)
          .maybeSingle();
      if (data != null) return data;
      // Fallback: superadmin for primary account
      if (u.email == 'work.prashantkhuva@gmail.com') {
        return {
          'role': 'superadmin',
          'can_manage_users': true,
          'can_view_all_data': true,
          'can_send_emails': true,
          'onboarding_completed': true,
        };
      }
      return null;
    } catch (_) {
      if (u.email == 'work.prashantkhuva@gmail.com') {
        return {
          'role': 'superadmin',
          'can_manage_users': true,
          'can_view_all_data': true,
          'can_send_emails': true,
          'onboarding_completed': true,
        };
      }
      return null;
    }
  }

  /// List all users with their roles (calls the RPC).
  static Future<List<Map<String, dynamic>>> listUsersWithRoles() async {
    final data = await instance.rpc('list_users_with_roles');
    if (data is List) {
      return data.cast<Map<String, dynamic>>();
    }
    return [];
  }

  /// Change a user's role (calls the RPC; superadmin only).
  static Future<String?> setUserRole(
    String targetUserId,
    String newRole,
  ) async {
    final res = await instance.rpc(
      'set_user_role',
      params: {'target_user_id': targetUserId, 'new_role': newRole},
    );
    if (res is Map && res['error'] != null) {
      return res['error'] as String;
    }
    return null;
  }
}
