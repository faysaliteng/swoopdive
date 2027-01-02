"""Writes SwoopDive.xcodeproj. The folders are taken as they are (Xcode's synchronized folders), so new files need no change here: python3 ios/tools/project.py"""
import os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
ids = {}
def i(name):
    if name not in ids: ids[name] = '5D1E%020X' % (len(ids) + 1)
    return ids[name]
def q(v): return '(' + ', '.join(q(x) for x in v) + ')' if isinstance(v, list) else '{' + ' '.join(f'{k} = {q(x)};' for k, x in v.items()) + '}' if isinstance(v, dict) else v if str(v).replace('_', '').replace('.', '').isalnum() and v != '' else '"%s"' % str(v).replace('"', '\\"')
out = []
def o(key, **k): out.append("\t\t%s = %s;" % (i(key), q(k)))
# The two scripts for web pages, which both phones share: they lie in the app as they are in phones/, and there is no second copy of them here.
SHARED = ['page.js', 'act.js']
TARGETS = {'SwoopDive': ('com.apple.product-type.application', 'app'), 'SwoopDiveTests': ('com.apple.product-type.bundle.unit-test', 'xctest'), 'SwoopDiveUITests': ('com.apple.product-type.bundle.ui-testing', 'xctest')}
common = {'SDKROOT': 'iphoneos', 'IPHONEOS_DEPLOYMENT_TARGET': '26.0', 'SWIFT_VERSION': '6.0', 'TARGETED_DEVICE_FAMILY': '1', 'MARKETING_VERSION': '1.0.0', 'CURRENT_PROJECT_VERSION': '1', 'CLANG_ENABLE_MODULES': 'YES', 'ENABLE_USER_SCRIPT_SANDBOXING': 'YES', 'SWIFT_UPCOMING_FEATURE_MEMBER_IMPORT_VISIBILITY': 'YES', 'GCC_TREAT_WARNINGS_AS_ERRORS': 'NO', 'STRING_CATALOG_GENERATE_SYMBOLS': 'NO', 'CODE_SIGN_STYLE': 'Automatic', 'ALWAYS_SEARCH_USER_PATHS': 'NO'}
each = {
    'SwoopDive': {'PRODUCT_NAME': '$(TARGET_NAME)', 'PRODUCT_BUNDLE_IDENTIFIER': 'com.swoopdive.app', 'GENERATE_INFOPLIST_FILE': 'YES', 'INFOPLIST_FILE': 'Config/Info.plist', 'INFOPLIST_KEY_CFBundleDisplayName': 'SwoopDive', 'INFOPLIST_KEY_LSApplicationCategoryType': 'public.app-category.productivity', 'INFOPLIST_KEY_NSHumanReadableCopyright': 'Copyright © 2026 Akron Logic', 'INFOPLIST_KEY_UISupportedInterfaceOrientations_iPhone': 'UIInterfaceOrientationPortrait UIInterfaceOrientationLandscapeLeft UIInterfaceOrientationLandscapeRight', 'INFOPLIST_KEY_UISupportedInterfaceOrientations_iPad': 'UIInterfaceOrientationPortrait UIInterfaceOrientationPortraitUpsideDown UIInterfaceOrientationLandscapeLeft UIInterfaceOrientationLandscapeRight', 'ASSETCATALOG_COMPILER_APPICON_NAME': 'AppIcon', 'LD_RUNPATH_SEARCH_PATHS': '$(inherited) @executable_path/Frameworks', 'ENABLE_PREVIEWS': 'YES'},
    'SwoopDiveTests': {'PRODUCT_NAME': '$(TARGET_NAME)', 'PRODUCT_BUNDLE_IDENTIFIER': 'com.swoopdive.app.tests', 'GENERATE_INFOPLIST_FILE': 'YES', 'TEST_HOST': '$(BUILT_PRODUCTS_DIR)/SwoopDive.app/SwoopDive', 'BUNDLE_LOADER': '$(TEST_HOST)'},
    'SwoopDiveUITests': {'PRODUCT_NAME': '$(TARGET_NAME)', 'PRODUCT_BUNDLE_IDENTIFIER': 'com.swoopdive.app.uitests', 'GENERATE_INFOPLIST_FILE': 'YES', 'TEST_TARGET_NAME': 'SwoopDive', 'INFOPLIST_KEY_NSAppTransportSecurity': ''}}
del each['SwoopDiveUITests']['INFOPLIST_KEY_NSAppTransportSecurity']
debug = {'DEBUG_INFORMATION_FORMAT': 'dwarf', 'ENABLE_TESTABILITY': 'YES', 'ONLY_ACTIVE_ARCH': 'YES', 'SWIFT_OPTIMIZATION_LEVEL': '-Onone', 'SWIFT_ACTIVE_COMPILATION_CONDITIONS': 'DEBUG', 'GCC_OPTIMIZATION_LEVEL': '0'}
release = {'DEBUG_INFORMATION_FORMAT': 'dwarf-with-dsym', 'SWIFT_COMPILATION_MODE': 'wholemodule', 'VALIDATE_PRODUCT': 'YES', 'ENABLE_NS_ASSERTIONS': 'NO'}
def configs(name, d, r):
    for c, s in (('Debug', d), ('Release', r)): o(f'{name}:{c}', isa='XCBuildConfiguration', buildSettings=s, name=c)
    o(f'{name}:list', isa='XCConfigurationList', buildConfigurations=[i(f'{name}:Debug'), i(f'{name}:Release')], defaultConfigurationIsVisible='0', defaultConfigurationName='Release')
configs('project', common | debug, common | release)
for t, (kind, ext) in TARGETS.items():
    configs(t, each[t], each[t])
    o(f'{t}:product', isa='PBXFileReference', explicitFileType='wrapper.application' if ext == 'app' else 'wrapper.cfbundle', includeInIndex='0', path=f'{t}.{ext}', sourceTree='BUILT_PRODUCTS_DIR')
    o(f'{t}:folder', isa='PBXFileSystemSynchronizedRootGroup', path=t, sourceTree='<group>')
    o(f'{t}:sources', isa='PBXSourcesBuildPhase', buildActionMask='2147483647', files=[], runOnlyForDeploymentPostprocessing='0')
    shared = SHARED if ext == 'app' else []
    for f in shared: o(f'phones:{f}', isa='PBXFileReference', lastKnownFileType='sourcecode.javascript', name=f, path=f'../phones/{f}', sourceTree='SOURCE_ROOT'); o(f'phones:{f}:in', isa='PBXBuildFile', fileRef=i(f'phones:{f}'))
    o(f'{t}:resources', isa='PBXResourcesBuildPhase', buildActionMask='2147483647', files=[i(f'phones:{f}:in') for f in shared], runOnlyForDeploymentPostprocessing='0')
    core = t != 'SwoopDiveUITests'
    if core:
        o(f'{t}:dep', isa='XCSwiftPackageProductDependency', productName='SwoopCore'); o(f'{t}:link', isa='PBXBuildFile', productRef=i(f'{t}:dep'))
    o(f'{t}:frameworks', isa='PBXFrameworksBuildPhase', buildActionMask='2147483647', files=[i(f'{t}:link')] if core and ext == 'app' else [], runOnlyForDeploymentPostprocessing='0')
    deps = []
    if ext != 'app':
        o(f'{t}:proxy', isa='PBXContainerItemProxy', containerPortal=i('root'), proxyType='1', remoteGlobalIDString=i('SwoopDive'), remoteInfo='SwoopDive'); o(f'{t}:needs', isa='PBXTargetDependency', target=i('SwoopDive'), targetProxy=i(f'{t}:proxy')); deps = [i(f'{t}:needs')]
    o(t, isa='PBXNativeTarget', buildConfigurationList=i(f'{t}:list'), buildPhases=[i(f'{t}:sources'), i(f'{t}:frameworks'), i(f'{t}:resources')], buildRules=[], dependencies=deps, fileSystemSynchronizedGroups=[i(f'{t}:folder')], name=t, packageProductDependencies=[i(f'{t}:dep')] if core and ext == 'app' else [], productName=t, productReference=i(f'{t}:product'), productType=kind)
o('package', isa='XCLocalSwiftPackageReference', relativePath='SwoopCore')
o('config', isa='PBXFileReference', lastKnownFileType='text.plist.xml', path='Config/Info.plist', sourceTree='<group>')
o('products', isa='PBXGroup', children=[i(f'{t}:product') for t in TARGETS], name='Products', sourceTree='<group>')
o('phones', isa='PBXGroup', children=[i(f'phones:{f}') for f in SHARED], name='phones', sourceTree='<group>')
o('main', isa='PBXGroup', children=[i(f'{t}:folder') for t in TARGETS] + [i('config'), i('phones'), i('products')], sourceTree='<group>')
o('root', isa='PBXProject', attributes={'BuildIndependentTargetsInParallel': '1', 'LastSwiftUpdateCheck': '2720', 'LastUpgradeCheck': '2720', 'ORGANIZATIONNAME': 'Akron Logic', 'TargetAttributes': {i('SwoopDiveTests'): {'TestTargetID': i('SwoopDive')}, i('SwoopDiveUITests'): {'TestTargetID': i('SwoopDive')}}}, buildConfigurationList=i('project:list'), developmentRegion='en', hasScannedForEncodings='0', knownRegions=['en', 'Base'], mainGroup=i('main'), minimizedProjectReferenceProxies='1', packageReferences=[i('package')], preferredProjectObjectVersion='77', productRefGroup=i('products'), projectDirPath='', projectRoot='', targets=[i(t) for t in TARGETS])
P = os.path.join(ROOT, 'SwoopDive.xcodeproj'); os.makedirs(os.path.join(P, 'xcshareddata/xcschemes'), exist_ok=True)
open(os.path.join(P, 'project.pbxproj'), 'w').write('// !$*UTF8*$!\n{\n\tarchiveVersion = 1;\n\tclasses = {};\n\tobjectVersion = 77;\n\tobjects = {\n' + '\n'.join(sorted(out)) + '\n\t};\n\trootObject = %s;\n}\n' % i('root'))
ref = lambda t: f'<BuildableReference BuildableIdentifier="primary" BlueprintIdentifier="{i(t)}" BuildableName="{t}.{TARGETS[t][1]}" BlueprintName="{t}" ReferencedContainer="container:SwoopDive.xcodeproj"/>'
open(os.path.join(P, 'xcshareddata/xcschemes/SwoopDive.xcscheme'), 'w').write(f'''<?xml version="1.0" encoding="UTF-8"?>
<Scheme LastUpgradeVersion="2720" version="1.7">
   <BuildAction parallelizeBuildables="YES" buildImplicitDependencies="YES"><BuildActionEntries><BuildActionEntry buildForTesting="YES" buildForRunning="YES" buildForProfiling="YES" buildForArchiving="YES" buildForAnalyzing="YES">{ref('SwoopDive')}</BuildActionEntry></BuildActionEntries></BuildAction>
   <TestAction buildConfiguration="Debug" selectedDebuggerIdentifier="Xcode.DebuggerFoundation.Debugger.LLDB" selectedLauncherIdentifier="Xcode.DebuggerFoundation.Launcher.LLDB" shouldUseLaunchSchemeArgsEnv="YES"><Testables><TestableReference skipped="NO">{ref('SwoopDiveTests')}</TestableReference><TestableReference skipped="NO">{ref('SwoopDiveUITests')}</TestableReference></Testables></TestAction>
   <LaunchAction buildConfiguration="Debug" selectedDebuggerIdentifier="Xcode.DebuggerFoundation.Debugger.LLDB" selectedLauncherIdentifier="Xcode.DebuggerFoundation.Launcher.LLDB" launchStyle="0" useCustomWorkingDirectory="NO" allowLocationSimulation="YES"><BuildableProductRunnable runnableDebuggingMode="0">{ref('SwoopDive')}</BuildableProductRunnable></LaunchAction>
   <ProfileAction buildConfiguration="Release" shouldUseLaunchSchemeArgsEnv="YES"><BuildableProductRunnable runnableDebuggingMode="0">{ref('SwoopDive')}</BuildableProductRunnable></ProfileAction>
   <AnalyzeAction buildConfiguration="Debug"/>
   <ArchiveAction buildConfiguration="Release" revealArchiveInOrganizer="YES"/>
</Scheme>
''')
print(len(out), 'objects')
