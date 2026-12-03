import 'dart:convert';
import 'package:crypto/crypto.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:local_auth/local_auth.dart';

enum MedoroAppRole { patient, doctor, nurse, staff }

class DeviceAuthService {
  static const _kTokenKey = 'medoro_hms_session_token';
  static const _kDeviceFingerprintKey = 'medoro_hms_device_fp';
  static const _kDbKeyKey = 'medoro_hms_sqlcipher_key';

  final FlutterSecureStorage _secureStorage;
  final LocalAuthentication _localAuth;

  DeviceAuthService({
    FlutterSecureStorage? secureStorage,
    LocalAuthentication? localAuth,
  })  : _secureStorage = secureStorage ??
            const FlutterSecureStorage(
              aOptions: AndroidOptions(encryptedSharedPreferences: true),
            ),
        _localAuth = localAuth ?? LocalAuthentication();

  Future<String> getOrCreateDeviceFingerprint(String seed) async {
    final existing = await _secureStorage.read(key: _kDeviceFingerprintKey);
    if (existing != null && existing.isNotEmpty) return existing;
    final digest = sha256.convert(utf8.encode('$seed:${DateTime.now().toUtc().toIso8601String()}')).toString();
    await _secureStorage.write(key: _kDeviceFingerprintKey, value: digest);
    return digest;
  }

  Future<String> getOrCreateDbPassphrase() async {
    final existing = await _secureStorage.read(key: _kDbKeyKey);
    if (existing != null && existing.isNotEmpty) return existing;
    final generated = sha256.convert(utf8.encode('medoro-offline-${DateTime.now().microsecondsSinceEpoch}')).toString();
    await _secureStorage.write(key: _kDbKeyKey, value: generated);
    return generated;
  }

  Future<void> saveSessionToken(String token) => _secureStorage.write(key: _kTokenKey, value: token);
  Future<String?> readSessionToken() => _secureStorage.read(key: _kTokenKey);
  Future<void> clearSession() => _secureStorage.delete(key: _kTokenKey);

  Future<bool> authenticateBiometric() async {
    final supported = await _localAuth.isDeviceSupported();
    if (!supported) return true;
    return _localAuth.authenticate(
      localizedReason: 'Verify identity to access encrypted patient & hospital records',
      options: const AuthenticationOptions(stickyAuth: true),
    );
  }
}
